/* ================= ADM: IMPORTAÇÃO ================= */
function AdmImportar(props) {
    const [aba, setAba] = useState('cargas');
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "subtabs" },
            [["cargas", "Importar cargas"], ["despesas", "Importar despesas"]].map(([id, label]) =>
                React.createElement("button", { key: id, type: "button",
                    className: "subtab" + (aba === id ? " on" : ""), onClick: () => setAba(id) }, label))),
        React.createElement("div", { hidden: aba !== 'cargas' }, React.createElement(AdmImportarCargas, props)),
        React.createElement("div", { hidden: aba !== 'despesas' }, React.createElement(AdmImportarDespesas, props)));
}

function AdmImportarCargas({ st, setSt, toast }) {
    const [resumo, setResumo] = useState(null);
    const [competenciasSelecionadas, setCompetenciasSelecionadas] = useState([]);
    const [placaSelecionada, setPlacaSelecionada] = useState('');
    const [dataInicial, setDataInicial] = useState('');
    const [dataFinal, setDataFinal] = useState('');
    const [erro, setErro] = useState('');
    const [lendo, setLendo] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [progresso, setProgresso] = useState(null);
    const fileRef = useRef(null);
    const processar = (file) => {
        setErro('');
        setResumo(null);
        setLendo(true);
        const rd = new FileReader();
        rd.onload = ev => {
            try {
                const wb = XLSX.read(ev.target.result, { type: 'array', cellDates: true });
                const nomeAba = wb.SheetNames.find(n => n.toUpperCase().trim() === 'CARGAS FROTA') || wb.SheetNames.find(n => n.toUpperCase().includes('BASE CARGAS FROTA'));
                if (!nomeAba)
                    throw new Error('Nenhuma aba de cargas encontrada. O arquivo precisa ter a aba "CARGAS FROTA".');
                const rows = XLSX.utils.sheet_to_json(wb.Sheets[nomeAba], { defval: null });
                if (!rows.length)
                    throw new Error('A aba "' + nomeAba + '" está vazia.');
                const cols = Object.keys(rows[0]);
                const obrig = ['DATA', 'PLACA', 'ORIGEM', 'DESTINO', 'PRODUTO', 'PESO (t)'];
                const faltando = obrig.filter(c => !cols.includes(c));
                if (faltando.length)
                    throw new Error('Colunas não encontradas na aba "' + nomeAba + '": ' + faltando.join(', ') + '. Confira se a planilha não foi alterada.');
                const colNota = cols.includes('N° NOTA') ? 'N° NOTA' : (cols.includes('Nº NOTA') ? 'Nº NOTA' : null);
                const novas = [];
                rows.forEach((r, indiceLinha) => {
                    if (!r['DATA'] || !r['PLACA'])
                        return;
                    let dt;
                    if (r['DATA'] instanceof Date) {
                        const d = r['DATA'];
                        // usa a data "de calendário" do Excel, imune a fuso horário
                        const ut = new Date(d.getTime() + d.getTimezoneOffset() * 60000 + 12 * 3600000);
                        dt = ut.getFullYear() + '-' + String(ut.getMonth() + 1).padStart(2, '0') + '-' + String(ut.getDate()).padStart(2, '0');
                    }
                    else {
                        dt = String(r['DATA']).slice(0, 10);
                    }
                    novas.push({ origemArquivo: file.name, linhaOrigem: indiceLinha + 2, abaOrigem: nomeAba, data: dt, placa: String(r['PLACA'] || '').trim().toUpperCase(), origem: r['ORIGEM'] || '', destino: r['DESTINO'] || '',
                        produto: r['PRODUTO'] || '', numeroNota: colNota ? String(r[colNota] || '') : '', valorTon: Number(r['R$/t']) || 0,
                        pesoTon: Number(r['PESO (t)']) || 0, pesoBruto: Number(r['PESO BRUTO']) || 0, freteTotal: Number(r['R$ TOTAL']) || 0,
                        premiacao: r['PREMIAÇÃO'] == null ? null : Number(r['PREMIAÇÃO']) || 0, maiorKM: String(r['MAIOR KM?'] || ''), distancia: Number(r['DISTANCIA']) || 0,
                        freteOriginal: Number(r['FRETE ORIGINAL']) || 0, diferenca: Number(r['DIFERENÇA']) || 0 });
                });
                // Sem NF, a sequência distingue ocorrências com os mesmos dados.
                const ocorrencias = new Map();
                novas.forEach(c => {
                    const identidade = JSON.stringify([c.data,c.placa,c.numeroNota,String(c.origem).toUpperCase(),String(c.destino).toUpperCase(),String(c.produto).toUpperCase(),Number(c.pesoBruto||c.pesoTon*1000),Number(c.pesoTon||0),Number(c.valorTon||0),Number(c.freteTotal||0),Number(c.distancia||0)]);
                    const seq = (ocorrencias.get(identidade) || 0) + 1;
                    ocorrencias.set(identidade,seq);
                    c.ocorrenciaIdentica = seq;
                });
                // Descontos e multas são tratados no módulo Premiação.
                const descNovos = [];
                const porCompetencia = {};
                novas.forEach(c => { const comp = c.data.slice(0, 7); (porCompetencia[comp] || (porCompetencia[comp] = [])).push(c); });
                const competencias = Object.keys(porCompetencia).sort();
                const atual = new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0');
                setCompetenciasSelecionadas([competencias.includes(atual) ? atual : competencias[competencias.length - 1]].filter(Boolean));
                setPlacaSelecionada('');
                setDataInicial('');
                setDataFinal('');
                setResumo({ arquivo: file.name, aba: nomeAba, total: rows.length, novas, porCompetencia, descNovos });
            }
            catch (e) {
                setErro(e.message);
            }
            setLendo(false);
        };
        rd.readAsArrayBuffer(file);
    };
    const competenciasDisponiveis = resumo ? Object.keys(resumo.porCompetencia).sort() : [];
    const placasDisponiveis = resumo ? [...new Set(resumo.novas.map(c => c.placa))].sort() : [];
    const cargasFiltradas = resumo ? resumo.novas.filter(c => competenciasSelecionadas.includes(c.data.slice(0, 7)) &&
        (!placaSelecionada || c.placa === placaSelecionada) &&
        (!dataInicial || c.data >= dataInicial) && (!dataFinal || c.data <= dataFinal)) : [];
    const porCompetenciaFiltrada = {};
    cargasFiltradas.forEach(c => { const comp = c.data.slice(0, 7); (porCompetenciaFiltrada[comp] || (porCompetenciaFiltrada[comp] = [])).push(c); });
    const alternarCompetencia = comp => setCompetenciasSelecionadas(atual => atual.includes(comp) ? atual.filter(x => x !== comp) : [...atual, comp].sort());
    const confirmar = async () => {
        const TAMANHO_LOTE = 25;
        const MAX_TENTATIVAS_LOTE = 6;
        if (!cargasFiltradas.length) {
            setErro('Selecione ao menos uma competência com cargas para importar.');
            return;
        }
        const porNota = new Map();
        const normalizar = valor => String(valor || '').trim().toUpperCase();
        for (const c of cargasFiltradas) {
            if (!normalizar(c.numeroNota)) continue;
            const chave = JSON.stringify([c.data, normalizar(c.placa).replace(/[^A-Z0-9]/g, ''),
                ...[c.numeroNota, c.origem, c.destino, c.produto].map(normalizar)]);
            const pesoBruto = c.pesoBruto || c.pesoTon * 1000;
            const valores = JSON.stringify([pesoBruto, c.pesoTon || pesoBruto / 1000, c.valorTon,
                c.freteTotal, c.premiacao, c.maiorKM, c.distancia, c.freteOriginal, c.diferenca]);
            const anterior = porNota.get(chave);
            if (anterior && anterior.valores !== valores) {
                setErro('A NF ' + c.numeroNota + ' da placa ' + c.placa + ' tem valores diferentes nas linhas ' +
                    anterior.linha + ' e ' + c.linhaOrigem + '. Mantenha a linha correta e carregue a planilha novamente.');
                return;
            }
            porNota.set(chave, { valores, linha: c.linhaOrigem });
        }
        setEnviando(true);
        setErro('');
        setProgresso({ processadas: 0, total: cargasFiltradas.length, lote: 0, totalLotes: Math.ceil(cargasFiltradas.length / TAMANHO_LOTE) });
        try {
            let novas = 0, atualizadas = 0, semAlteracao = 0, duplicadasRemovidas = 0;
            const lotes = [];
            Object.entries(porCompetenciaFiltrada).forEach(([competencia, cargas]) => {
                for (let inicio = 0; inicio < cargas.length; inicio += TAMANHO_LOTE)
                    lotes.push({ competencia, cargas: cargas.slice(inicio, inicio + TAMANHO_LOTE) });
            });
            let processadas = 0;
            for (let indice = 0; indice < lotes.length; indice++) {
                const { competencia, cargas } = lotes[indice];
                let r = null;
                for (let tentativa = 1; tentativa <= MAX_TENTATIVAS_LOTE; tentativa++) {
                    try {
                        r = await ApiService.importarCargas(competencia, cargas);
                        break;
                    }
                    catch (e) {
                        const status = Number(e.status || 0);
                        const falhaTemporaria = !status || [408, 425, 429, 500, 502, 503, 504].includes(status) || e.name === 'AbortError' || /failed to fetch|network|timeout|aborted/i.test(String(e.message || ''));
                        if (limiteDiarioD1(e) || tentativa === MAX_TENTATIVAS_LOTE || !falhaTemporaria) {
                            e.message = 'Falha no lote ' + (indice + 1) + ' de ' + lotes.length + ' (' + competencia + '): ' + e.message;
                            throw e;
                        }
                        const espera = Math.min(60000, 5000 * Math.pow(2, tentativa - 1));
                        setErro('Instabilidade no lote ' + (indice + 1) + '. Nova tentativa automática ' + (tentativa + 1) + ' de ' + MAX_TENTATIVAS_LOTE + ' em ' + Math.ceil(espera / 1000) + 's...');
                        await new Promise(resolve => setTimeout(resolve, espera));
                    }
                }
                setErro('');
                novas += Number(r.novas ?? r.gravadas ?? 0);
                atualizadas += Number(r.atualizadas || 0);
                semAlteracao += Number(r.semAlteracao || 0);
                duplicadasRemovidas += Number(r.duplicadasRemovidas || 0);
                processadas += cargas.length;
                setProgresso({ processadas, total: cargasFiltradas.length, lote: indice + 1, totalLotes: lotes.length });
                await new Promise(resolve => setTimeout(resolve, 1200));
            }
            /* A importação já foi confirmada lote a lote pela API. Não consulta
               /cargas/me novamente aqui: essa leitura era pesada e podia falhar depois
               de uma importação bem-sucedida, exibindo um falso "Failed to fetch".
               As telas que precisam das cargas consultam a competência necessária ao
               serem abertas. */
            setErro('');
            toast(novas + ' novas, ' + atualizadas + ' atualizadas, ' + semAlteracao + ' já estavam iguais' + (duplicadasRemovidas ? ' e ' + duplicadasRemovidas + ' duplicadas removidas.' : '.'));
            setResumo(null);
            setProgresso(null);
        }
        catch (e) {
            const inc = e.detalhe && e.detalhe.inconsistencias;
            setErro(e.message + (Array.isArray(inc) && inc.length ? ' Primeiros casos: ' + inc.slice(0, 5).map(x => x.placa + ' em ' + dataBR(x.data) + ' — ' + x.motivo).join('; ') : ''));
        }
        finally {
            setEnviando(false);
        }
    };
    return (React.createElement(React.Fragment, null,
        React.createElement("h2", null, "Importar planilha"),
        React.createElement("div", { className: "card" },
            React.createElement("p", { style: { marginBottom: 12 } },
                "Envie a ",
                React.createElement("b", null, "planilha CARGAS FROTA (.xlsx)"),
                " para importar cargas operacionais no D1. Premiação e descontos são tratados em módulo próprio."),
            React.createElement("div", { className: "drop" },
                React.createElement("div", { style: { fontSize: 30, marginBottom: 6 } }, "\uD83D\uDCE5"),
                lendo ? 'Lendo o arquivo...' : 'Selecione o arquivo .xlsm ou .xlsx',
                React.createElement("div", { style: { marginTop: 12 } },
                    React.createElement("button", { className: "btn btn-p", onClick: () => fileRef.current.click() }, "Escolher arquivo"),
                    React.createElement("input", { type: "file", accept: ".xlsx,.xlsm", style: { display: 'none' }, ref: fileRef, onChange: e => { if (e.target.files[0])
                            processar(e.target.files[0]); e.target.value = ''; } }))),
            erro && React.createElement("div", { className: "erro-box", style: { marginTop: 12 } }, erro)),
        resumo &&
            React.createElement("div", { className: "card" },
                React.createElement("h3", null, "Confer\u00EAncia antes de importar"),
                React.createElement("div", { className: "muted", style: { marginBottom: 8 } },
                    resumo.arquivo,
                    " \u00B7 aba \"",
                    resumo.aba,
                    "\" \u00B7 motorista e tipo ser\u00E3o resolvidos pela placa e vig\u00EAncia"),
                React.createElement("div", { className: "linha-item" },
                    React.createElement("span", null, "Linhas lidas"),
                    React.createElement("b", { className: "num" }, resumo.total)),
                React.createElement("div", { style: { marginTop: 14 } },
                    React.createElement("b", null, "Compet\u00EAncias a importar")),
                React.createElement("div", { className: "row", style: { gap: 8, marginTop: 8, flexWrap: 'wrap' } }, competenciasDisponiveis.map(comp => React.createElement("label", { key: comp, className: "btn btn-s btn-sm", style: { cursor: 'pointer', background: competenciasSelecionadas.includes(comp) ? 'var(--mata)' : 'white', color: competenciasSelecionadas.includes(comp) ? 'white' : 'inherit' } },
                    React.createElement("input", { type: "checkbox", checked: competenciasSelecionadas.includes(comp), onChange: () => alternarCompetencia(comp), style: { display: 'none' } }),
                    comp))),
                React.createElement("div", { className: "row", style: { gap: 10, marginTop: 12, alignItems: 'end', flexWrap: 'wrap' } },
                    React.createElement("label", { style: { minWidth: 170, flex: 1 } },
                        "Placa (opcional)",
                        React.createElement("select", { value: placaSelecionada, onChange: e => setPlacaSelecionada(e.target.value), disabled: enviando },
                            React.createElement("option", { value: "" }, "Todas as placas"),
                            placasDisponiveis.map(p => React.createElement("option", { key: p, value: p }, p)))),
                    React.createElement("label", { style: { minWidth: 145 } },
                        "Data inicial",
                        React.createElement("input", { type: "date", value: dataInicial, onChange: e => setDataInicial(e.target.value), disabled: enviando })),
                    React.createElement("label", { style: { minWidth: 145 } },
                        "Data final",
                        React.createElement("input", { type: "date", value: dataFinal, onChange: e => setDataFinal(e.target.value), disabled: enviando }))),
                React.createElement("div", { className: "linha-item", style: { marginTop: 12 } },
                    React.createElement("span", null, "Cargas que ser\u00E3o comparadas"),
                    React.createElement("b", { className: "num", style: { color: 'var(--mata)' } }, cargasFiltradas.length)),
                React.createElement("div", { className: "linha-item" },
                    React.createElement("span", null, "Compet\u00EAncias selecionadas"),
                    React.createElement("b", { className: "num" }, competenciasSelecionadas.join(', ') || 'Nenhuma')),
                enviando && progresso && React.createElement("div", { className: "aviso-box", style: { marginTop: 12 } },
                    React.createElement("b", null,
                        "Importando: ",
                        progresso.processadas,
                        " de ",
                        progresso.total,
                        " cargas"),
                    React.createElement("div", { className: "muted" },
                        "Lote ",
                        progresso.lote,
                        " de ",
                        progresso.totalLotes,
                        ". N\u00E3o feche esta tela."),
                    React.createElement("div", { style: { height: 8, background: '#dfe7e2', borderRadius: 8, marginTop: 8, overflow: 'hidden' } },
                        React.createElement("div", { style: { height: '100%', width: Math.round((progresso.processadas / Math.max(1, progresso.total)) * 100) + '%', background: 'var(--mata)', transition: 'width .2s' } }))),
                React.createElement("div", { className: "row", style: { marginTop: 12 } },
                    React.createElement("button", { className: "btn btn-g", onClick: () => setResumo(null), disabled: enviando }, "Cancelar"),
                    React.createElement("button", { className: "btn btn-p grow", onClick: confirmar, disabled: enviando || !cargasFiltradas.length }, enviando ? 'Importando em lotes...' : 'Confirmar importação'))),
        React.createElement("div", { className: "aviso-box" }, "A planilha completa \u00E9 lida apenas no navegador. Somente as compet\u00EAncias, placa e per\u00EDodo selecionados s\u00E3o enviados \u00E0 API. Com NF, a mesma data, placa, rota e produto identificam a carga. Peso e frete corrigidos atualizam o lançamento existente.")));
}

const COLUNAS_DESPESAS = {
    NEGOCIO: 'negocio', EMPRESA: 'empresa', DATA: 'data', 'CODIGO ITEM': 'item',
    'DESCRICAO ITEM': 'descricaoItem', CLIFOR: 'clifor', 'NOME CLIFOR': 'nomeClifor',
    'CENTRO CUSTO': 'centroCusto', 'DESCRICAO CENTRO CUSTO': 'descricaoCentroCusto',
    'CONTA CONTABIL': 'conta', 'DESCRICAO CONTA CONTABIL': 'descricaoConta',
    ORIGEM: 'origem', LOTE: 'lote', 'N° DOCUMENTO': 'documento', 'QT DOC': 'quantidade', VALOR: 'valor'
};

function lerPlanilhaDespesas(workbook) {
    const aba = workbook.SheetNames.find(nome => nome.trim().toUpperCase() === 'CUSTOS');
    if (!aba) throw new Error('A aba CUSTOS não foi encontrada.');
    const linhas = XLSX.utils.sheet_to_json(workbook.Sheets[aba], { header: 1, defval: '' });
    const normalizar = v => String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .trim().toUpperCase().replace(/\s+/g, ' ');
    const chaves = Object.keys(COLUNAS_DESPESAS);
    const indice = linhas.findIndex(linha => chaves.every(c => linha.map(normalizar).includes(c)));
    if (indice < 0) throw new Error('Confira o cabeçalho do relatório de custos.');
    const cabecalho = linhas[indice].map(normalizar);
    const colunas = chaves.map(c => [COLUNAS_DESPESAS[c], cabecalho.indexOf(c)]);
    const pad = n => String(n).padStart(2, '0');
    const lancamentos = [];
    for (const [i, linha] of linhas.slice(indice + 1).entries()) {
        if (linha.every(v => v === '')) continue;
        const dados = Object.fromEntries(colunas.map(([k, j]) => [k, String(linha[j] ?? '').trim()]));
        const valor = linha[cabecalho.indexOf('VALOR')];
        const dataExcel = /^\d+(\.\d+)?$/.test(dados.data)
            ? XLSX.SSF.parse_date_code(Number(dados.data), { date1904: workbook.Workbook?.WBProps?.date1904 })
            : null;
        if (dataExcel) dados.data = [dataExcel.y, pad(dataExcel.m), pad(dataExcel.d)].join('-');
        else dados.data = dados.data.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data) || !/^\d{1,18}$/.test(dados.conta) ||
            !dados.empresa || !dados.centroCusto || !Number.isFinite(valor)) {
            throw new Error('Linha ' + (indice + i + 2) + ': confira data, conta, empresa, centro de custo e valor.');
        }
        lancamentos.push({ ...dados, valor });
    }
    if (!lancamentos.length) throw new Error('O arquivo não contém lançamentos.');
    return lancamentos;
}

// Mantém a leitura da placa alinhada com o indicador de despesas.
function placaCentroCustoDespesa(descricao) {
    const centro = descricao.trim().toUpperCase();
    const inicio = centro.indexOf('PLACA ');
    const placa = inicio < 0 ? '' : centro.slice(inicio + 6).replace(/[ -]/g, '').slice(0, 7);
    return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa) ? placa : '';
}

const ROTA_SINCRONIZAR_DESPESAS = '/admin/despesas/sincronizar';
const moedaConciliacaoDespesa = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format;
const dataConciliacaoDespesa = new Intl.DateTimeFormat('pt-BR',{
    dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'
}).format;

function ResumoSincronizacaoDespesas({ resumo }) {
    const h = React.createElement;
    const moeda = moedaConciliacaoDespesa;
    const itens = [
        ['Entram',resumo.entradas,moeda(resumo.valorEntradas)],
        ['Mudam',resumo.alteracoes,'Diferença de '+moeda(resumo.diferencaAlteracoes)],
        ['Saem',resumo.retiradas,moeda(resumo.valorRetiradas)]
    ];
    return h(React.Fragment,null,
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:8,marginBlock:12}},
            itens.map(([rotulo,quantidade,valor])=>h('div',{className:'card',key:rotulo,style:{padding:10}},
                h('strong',null,rotulo),h('div',{className:'num'},quantidade+' lançamento(s)'),h('small',null,valor)))),
        h('p',null,'Total do recorte: ',h('strong',null,moeda(resumo.valorAtual)),' → ',
            h('strong',null,moeda(resumo.valorNovo)),' · ',resumo.mantidas,' lançamentos mantidos.'),
        h('div',{style:{overflowX:'auto',marginBottom:12}},h('table',null,
            h('thead',null,h('tr',null,['Competência','Entram','Mudam','Saem','Total após sincronizar']
                .map(titulo=>h('th',{scope:'col',key:titulo},titulo)))),
            h('tbody',null,resumo.porMes.map(m=>h('tr',{key:m.mes},
                h('td',null,m.mes.slice(5)+'/'+m.mes.slice(0,4)),h('td',null,m.entradas),
                h('td',null,m.alteracoes),h('td',null,m.retiradas),h('td',{className:'num'},moeda(m.valorNovo))))))));
}

function AdmImportarDespesas() {
    const h = React.createElement;
    const [previa, setPrevia] = useState(null);
    const [meses, setMeses] = useState([]);
    const [placasExcluidas, setPlacasExcluidas] = useState([]);
    const [incluirSemPlaca, setIncluirSemPlaca] = useState(true);
    const [buscaPlaca, setBuscaPlaca] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    const [retorno, setRetorno] = useState('');
    const [sincronizacao,setSincronizacao] = useState(null);
    const [historico,setHistorico] = useState(null);
    const [estorno,setEstorno] = useState(null);
    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const selecionadas = new Set(meses);
    const excluidas = new Set(placasExcluidas);
    const termoPlaca = buscaPlaca.trim().toUpperCase().replace(/[ -]/g, '');
    const placasVisiveis = previa?.placas.filter(placa => placa.includes(termoPlaca)) || [];
    const noPeriodo = previa?.itens.filter(({linha})=>selecionadas.has(linha.data.slice(0,7))) || [];
    const linhas = noPeriodo.filter(({placa})=>placa ? !excluidas.has(placa) : incluirSemPlaca)
        .map(({linha})=>linha);
    const total = linhas.reduce((soma, linha) => soma + linha.valor, 0);
    const estiloCaixa = {display:'flex',alignItems:'center',gap:8,margin:0};
    const estiloMarcacao = {width:16,height:16,margin:0,accentColor:'var(--mata)'};


    async function carregar(arquivo) {
        if (!arquivo) return;
        setOcupado(true);
        setPrevia(null);
        setMeses([]);
        setPlacasExcluidas([]);
        setIncluirSemPlaca(true);
        setBuscaPlaca('');
        setErro('');
        setRetorno('');
        try {
            const linhasArquivo = lerPlanilhaDespesas(XLSX.read(await arquivo.arrayBuffer()));
            const competencias = [...new Set(linhasArquivo.map(linha => linha.data.slice(0, 7)))].sort();
            const itens = linhasArquivo.map(linha => ({linha, placa:placaCentroCustoDespesa(linha.descricaoCentroCusto)}));
            const placas = [...new Set(itens.map(item=>item.placa).filter(Boolean))].sort();
            setPrevia({ arquivo:arquivo.name, itens, competencias, placas, temCustosGerais:itens.some(item=>!item.placa) });
        } catch (e) { setErro(e.message); }
        finally { setOcupado(false); }
    }

    async function gravar() {
        if (ocupado || !linhas.length) return;
        setOcupado(true);
        setErro('');
        setRetorno('');
        try {
            const r = await ApiService._req('POST', '/admin/despesas/importar', { linhas });
            setRetorno(r.novas + ' lançamentos importados. ' + r.repetidas + ' lançamentos idênticos já estavam gravados.');
        } catch (e) { setErro(e.message); }
        finally { setOcupado(false); }
    }

    async function conferirSincronizacao() {
        if (ocupado || !noPeriodo.length) return;
        setOcupado(true);
        setErro('');
        setRetorno('');
        const placasArquivo = [...new Set(noPeriodo.map(({placa})=>placa).filter(Boolean))];
        const dados = {
            arquivo:previa.arquivo, meses, placasArquivo,
            placasSelecionadas:placasArquivo.filter(placa=>!excluidas.has(placa)),
            incluirSemPlaca:incluirSemPlaca && noPeriodo.some(({placa})=>!placa), linhas
        };
        try {
            const r = await ApiService._req('POST',ROTA_SINCRONIZAR_DESPESAS+'/previa',{...dados,acao:'prever'});
            setSincronizacao({...r,dados});
        } catch (e) { setErro(e.message); }
        finally { setOcupado(false); }
    }

    async function aplicarSincronizacao() {
        if (ocupado || !sincronizacao) return;
        setOcupado(true);
        setErro('');
        try {
            const { dados, assinatura } = sincronizacao;
            const r = await ApiService._req('POST',ROTA_SINCRONIZAR_DESPESAS,{...dados,assinatura,acao:'aplicar'});
            setSincronizacao(null);
            setRetorno(r.aplicada ? 'Sincronização concluída. '+r.resumo.entradas+' novo(s), '+r.resumo.alteracoes+
                ' alterado(s) e '+r.resumo.retiradas+' retirado(s). Consulte o histórico para estornar.' :
                'As despesas do recorte já correspondem à planilha.');
        } catch (e) {
            if (e.status===409) setSincronizacao(null);
            setErro(e.message);
        }
        finally { setOcupado(false); }
    }

    async function abrirHistorico() {
        if (ocupado) return;
        setOcupado(true);
        setErro('');
        try {
            const r = await ApiService._req('GET',ROTA_SINCRONIZAR_DESPESAS);
            setHistorico(r.historico);
        } catch (e) { setErro(e.message); }
        finally { setOcupado(false); }
    }

    async function confirmarEstorno() {
        if (ocupado || !estorno) return;
        setOcupado(true);
        setErro('');
        try {
            await ApiService._req('POST',ROTA_SINCRONIZAR_DESPESAS,{acao:'estornar',id:estorno.id});
            setHistorico(itens=>itens.map(item=>item.id===estorno.id ?
                {...item,podeEstornar:false,estornada_em:new Date().toISOString()} : item));
            setEstorno(null);
            setRetorno('Sincronização estornada. Os lançamentos anteriores foram restaurados.');
        } catch (e) { setErro(e.message); }
        finally { setOcupado(false); }
    }

    const aviso = erro && h('div',{className:'erro-box',role:'alert'},erro);
    const fecharModal = () => {
        if (ocupado) return;
        setSincronizacao(null);
        setHistorico(null);
        setEstorno(null);
        setErro('');
    };
    const foraDoModal = !sincronizacao && !historico && !estorno;
    const resumo = sincronizacao?.resumo;
    const escopo = sincronizacao?.escopo;
    const desmarcadas = escopo?.placasArquivo.filter(p=>!escopo.placasSelecionadas.includes(p)) || [];
    const temMudanca = resumo && (resumo.entradas || resumo.alteracoes || resumo.retiradas);

    return h('section', { className: 'card' },
        h('div',{className:'row',style:{justifyContent:'space-between',gap:8,flexWrap:'wrap',marginBottom:8}},
            h('h3',null,'Importar despesas'),
            h('button',{type:'button',className:'btn btn-s btn-sm',disabled:ocupado,onClick:abrirHistorico},
                'Histórico de sincronizações')),
        h('label', null, 'Relatório de custos (.xlsx ou .xlsm)',
            h('input', { type: 'file', accept: '.xlsx,.xlsm', disabled: ocupado, onChange: e => {
                void carregar(e.target.files[0]);
                e.target.value = '';
            } })),
        ocupado && h('p', { role: 'status' }, 'Processando despesas…'),
        foraDoModal && aviso,
        previa && h(React.Fragment, null,
            h('p', { className: 'muted' }, previa.arquivo),
            h('fieldset', { style: { marginBlock: 12, padding: 10 } },
                h('legend', null, 'Meses para importar'),
                h('div', { className: 'row', style: { gap: 8, flexWrap: 'wrap' } },
                    previa.competencias.map(mes => h('label', { key: mes, className: 'btn btn-s btn-sm' },
                        h('input', { type: 'checkbox', checked: selecionadas.has(mes), disabled: ocupado,
                            onChange: () => setMeses(selecionadas.has(mes) ? meses.filter(m => m !== mes) : [...meses, mes]) }),
                        mes.slice(5) + '/' + mes.slice(0, 4)))),
                h('button', { type: 'button', className: 'btn btn-s btn-sm', style: { marginTop: 8 }, disabled: ocupado,
                    onClick: () => setMeses(meses.length === previa.competencias.length ? [] : previa.competencias) },
                    meses.length === previa.competencias.length ? 'Limpar seleção' : 'Selecionar todos')),
            h('fieldset',{style:{marginBlock:12,padding:10},disabled:ocupado},
                h('legend',null,'Placas para importar'),
                previa.placas.length > 0 && h(React.Fragment,null,
                    h('div',{className:'row',style:{gap:8,flexWrap:'wrap'}},
                        h('button',{type:'button',className:'btn btn-s btn-sm',disabled:!excluidas.size,
                            onClick:()=>setPlacasExcluidas([])},'Selecionar todas'),
                        h('button',{type:'button',className:'btn btn-s btn-sm',disabled:excluidas.size===previa.placas.length,
                            onClick:()=>setPlacasExcluidas(previa.placas)},'Desmarcar todas'),
                        h('span',{className:'muted'},(previa.placas.length-excluidas.size)+' de '+previa.placas.length+' placas selecionadas')),
                    previa.placas.length > 8 && h('input',{type:'search',value:buscaPlaca,placeholder:'Buscar placa',
                        'aria-label':'Buscar placa no arquivo',style:{marginBlock:8,maxWidth:300},
                        onChange:e=>setBuscaPlaca(e.target.value)}),
                    h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(128px,1fr))',
                        gap:8,maxHeight:200,overflowY:'auto',padding:'6px 2px',marginBlock:6}},
                        placasVisiveis.map(placa=>h('label',{key:placa,style:estiloCaixa},
                            h('input',{type:'checkbox',checked:!excluidas.has(placa),style:estiloMarcacao,
                                onChange:e=>setPlacasExcluidas(v=>e.target.checked ? v.filter(p=>p!==placa) : [...v,placa])}),placa))),
                    !placasVisiveis.length && h('p',{className:'muted'},'Nenhuma placa encontrada.')),
                previa.temCustosGerais && h('label',{style:{...estiloCaixa,paddingBlock:6}},
                    h('input',{type:'checkbox',checked:incluirSemPlaca,style:estiloMarcacao,
                        onChange:e=>setIncluirSemPlaca(e.target.checked)}),'Incluir despesas sem placa')),
            h('p', { role: 'status' }, linhas.length + ' lançamentos selecionados · ' + moeda.format(total)),
            h('div',{className:'row',style:{flexWrap:'wrap',gap:8}},
                h('button',{type:'button',className:'btn btn-p',disabled:ocupado || !linhas.length,onClick:gravar},
                    'Confirmar importação'),
                h('button',{type:'button',className:'btn btn-s',
                    disabled:ocupado || !noPeriodo.some(({placa})=>placa || incluirSemPlaca),
                    onClick:conferirSincronizacao},'Sincronizar competências'))),
        retorno && h('p',{role:'status',style:{marginTop:10}},retorno),
        sincronizacao && h(Modal,{titulo:'Prévia da sincronização',large:true,onClose:fecharModal},
            aviso,
            h('p',null,'Escopo: ',h('strong',null,escopo.arquivo),' · ',escopo.meses.length,' competência(s) · ',
                escopo.placasArquivo.length,' placa(s) do relatório. ',
                escopo.incluirSemPlaca ? 'Inclui despesas sem placa do relatório.' : ''),
            desmarcadas.length>0 && h('p',null,h('strong',null,'Placas desmarcadas '),desmarcadas.join(', ')),
            h(ResumoSincronizacaoDespesas,{resumo}),
            !temMudanca && h('p',{role:'status'},'As despesas do recorte já correspondem à planilha.'),
            h('p',{className:'muted'},'Os lançamentos retirados ficam arquivados no histórico de sincronizações.'),
            h('div',{className:'row',style:{gap:8,flexWrap:'wrap',marginTop:12}},
                h('button',{type:'button',className:'btn btn-s',disabled:ocupado,onClick:fecharModal},'Voltar'),
                h('button',{type:'button',className:'btn btn-p',disabled:ocupado || !temMudanca,onClick:aplicarSincronizacao},
                    ocupado?'Sincronizando…':'Aplicar sincronização'))),
        historico && !estorno && h(Modal,{titulo:'Histórico de sincronizações',large:true,onClose:fecharModal},
            aviso,
            historico.length ? h('div',{style:{overflowX:'auto'}},h('table',null,
                h('thead',null,h('tr',null,['Data','Relatório','Alterações','Situação'].map(titulo=>
                    h('th',{scope:'col',key:titulo},titulo)))),
                h('tbody',null,historico.map(item=>h('tr',{key:item.id},
                    h('td',null,dataConciliacaoDespesa(new Date(item.criada_em.replace(' ','T')+'Z'))),
                    h('td',null,item.arquivo,h('div',{className:'muted'},item.escopo.meses.join(', '))),
                    h('td',null,item.resumo.entradas+' novos · '+item.resumo.alteracoes+' alterados · '+
                        item.resumo.retiradas+' retirados'),
                    h('td',null,item.podeEstornar ? h('button',{type:'button',className:'btn btn-s btn-sm',
                        disabled:ocupado,onClick:()=>setEstorno(item)},'Estornar') :
                        item.estornada_em ? 'Estornada' : 'Há importações posteriores')))))) :
                h('p',{className:'muted'},'Nenhuma sincronização registrada.')),
        estorno && h(Modal,{titulo:'Estornar sincronização',onClose:fecharModal},
            aviso,
            h('p',null,'Estornar ',h('strong',null,estorno.arquivo),' nas competências ',estorno.escopo.meses.join(', '),'.'),
            h('p',null,'Os lançamentos anteriores serão restaurados. Os que entraram nessa sincronização serão retirados.'),
            h('div',{className:'row',style:{gap:8,flexWrap:'wrap',marginTop:12}},
                h('button',{type:'button',className:'btn btn-s',disabled:ocupado,onClick:()=>{setErro('');setEstorno(null);}},
                    'Voltar ao histórico'),
                h('button',{type:'button',className:'btn btn-p',disabled:ocupado,onClick:confirmarEstorno},
                    ocupado?'Estornando…':'Confirmar estorno'))));
}
