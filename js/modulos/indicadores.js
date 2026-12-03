const ABAS_INDICADORES = [
    ['INDICADORES_FROTA_PESADA', 'Frota Pesada'],
    ['INDICADORES_FROTA_LEVE', 'Frota Leve']
];

function podeAbaIndicadores(user, codigo) {
    return (user?.areasAcesso || []).map(normalizarPerfil).includes('INDICADORES') &&
        (user?.subtelasAcesso || []).map(normalizarPerfil).includes(codigo);
}

function AdmIndicadores({ user }) {
    const h = React.createElement;
    const abas = ABAS_INDICADORES.filter(([codigo]) => podeAbaIndicadores(user, codigo));
    const [selecionada, setSelecionada] = React.useState(null);
    const ativa = abas.some(([codigo]) => codigo === selecionada) ? selecionada : abas[0]?.[0];

    if (!ativa) return null;
    return h('section', null,
        h('div', { className: 'subtabs', style: { marginBottom: 14 }, 'aria-label': 'Subtelas de Indicadores' },
            abas.map(([codigo, rotulo]) => h('button', {
                key: codigo, type: 'button', className: 'subtab' + (ativa === codigo ? ' on' : ''),
                'aria-pressed': ativa === codigo, onClick: () => setSelecionada(codigo)
            }, rotulo))),
        ativa === 'INDICADORES_FROTA_PESADA' ? h(IndicadoresFrotaPesada) :
            h('div', { className: 'card' }, h('h2', null, 'Frota Leve'),
                h('p', null, 'Os indicadores da frota leve serão disponibilizados nesta subtela.')));
}

function cabecalhoOrdenacaoData(rotulo, ordem, alternar) {
    const h = React.createElement;
    return h('th', { key: rotulo, scope: 'col', 'aria-sort': ordem === 'asc' ? 'ascending' : 'descending' },
        h('button', { type: 'button', className: 'ind-ordenar-data', onClick: alternar },
            rotulo, h('span', { 'aria-hidden': true }, ordem === 'asc' ? '↑' : '↓')));
}

function FiltroMultiploIndicadores({ nome, selecionados, mudar, opcoes }) {
    const h = React.createElement;
    const ref = React.useRef(null);
    const [aberto, setAberto] = React.useState(false);
    const [busca, setBusca] = React.useState('');
    const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const termo = normalizar(busca.trim());
    const opcoesDisponiveis = [...opcoes,...selecionados.filter(id=>!opcoes.some(([chave])=>chave===id))
        .map(id=>[id,nome==='Placa' && id==='sem' ? nomePlacaDespesa('') : id])];
    const visiveis = opcoesDisponiveis.filter(([,rotulo]) => normalizar(String(rotulo)).includes(termo));
    const unico = opcoesDisponiveis.find(([id])=>id===selecionados[0])?.[1] ?? selecionados[0];
    const resumo = !selecionados.length ? 'Todos' : selecionados.length === 1 ? unico : selecionados.length+' selecionados';
    React.useEffect(()=>{
        if (!aberto) return;
        function fecharFora(evento) {
            if (!ref.current?.contains(evento.target) && ref.current) ref.current.open = false;
        }
        document.addEventListener('pointerdown',fecharFora);
        return ()=>document.removeEventListener('pointerdown',fecharFora);
    },[aberto]);
    return h('div',{className:'ind-filtro-multiplo'},
        h('span',{className:'ind-filtro-nome'},nome),
        h('details',{ref,className:'ind-seletor',
            onToggle:e=>{setAberto(e.currentTarget.open);if(!e.currentTarget.open)setBusca('');},
            onKeyDown:e=>{
                if(e.key!=='Escape' || !ref.current.open) return;
                e.stopPropagation();
                ref.current.open=false;
                ref.current.querySelector('summary').focus();
            }},
            h('summary',{'aria-label':nome+': '+resumo},h('span',null,resumo),h('span',{'aria-hidden':true},'⌄')),
            h('div',{className:'ind-seletor-painel'},
                opcoesDisponiveis.length>8 && h('input',{type:'search','aria-label':'Buscar em '+nome,placeholder:'Buscar…',
                    value:busca,onChange:e=>setBusca(e.target.value)}),
                h('button',{type:'button',className:'btn btn-s btn-sm',disabled:!selecionados.length,
                    onClick:()=>mudar([])},'Selecionar todos'),
                h('div',{className:'ind-seletor-lista'},
                    visiveis.map(([id,rotulo])=>h('label',{key:id},
                        h('input',{type:'checkbox',checked:selecionados.includes(id),
                            onChange:e=>mudar(e.target.checked ? [...selecionados,id] : selecionados.filter(v=>v!==id))}),
                        h('span',null,rotulo))),
                    !visiveis.length && h('p',{className:'muted'},'Nenhuma opção encontrada.')))));
}

function acaoFiltroPlaca(filtro, placa, rotulo = placa) {
    const ativa = filtro.placas.includes(placa);
    return {type:'button','aria-pressed':ativa,
        'aria-label':(ativa?'Remover filtro de placa ':'Filtrar por placa ')+rotulo,
        onClick:()=>filtro.alternar(placa)};
}

function botaoPlacaIndicadores(filtro, placa, rotulo = placa) {
    return React.createElement('button',{...acaoFiltroPlaca(filtro,placa,rotulo),className:'ind-placa-botao'},rotulo);
}

const FILTROS_INDICADORES_INICIAIS = {placa:[],motorista:[],tipo:[],anoFabricacao:[],situacao:[],situacaoMetas:[],categoria:[]};
const SITUACOES_VEICULO_INDICADORES = [['ativo','Ativo'],['inativo','Inativo'],['sem','Sem situação cadastrada']];
const SITUACOES_METAS_INDICADORES = [['dentro','Dentro da meta'],['fora','Fora da meta'],['sem','Sem meta aplicável']];
const chavePlacaMesIndicadores = linha => linha.placa+'/'+linha.mes;
const centavosIndicadores = valor => Math.round(valor*100);

function situacaoMetaFaturamento(linha) {
    if (linha?.meta==null) return 'sem';
    return centavosIndicadores(linha.faturamento)>=centavosIndicadores(linha.meta) ? 'dentro' : 'fora';
}

function faturamentoDosMotoristas(linha, motorista) {
    if (!linha || !motorista.length) return linha;
    const grupo = (linha.motoristas || []).filter(m=>motorista.includes(m.id));
    const soma = campo => grupo.reduce((total,m)=>total+m[campo],0);
    return grupo.length ? {...linha,faturamento:soma('faturamento'),peso:soma('peso'),
        cargas:soma('cargas'),motoristas:grupo} : null;
}

function metaDespesaVeiculo(linha, metas, categorias, motorista) {
    if (!linha?.placa || motorista.length) return null;
    const meta = metas.get(linha.tipoId);
    const valores = categorias.length ? categorias.map(c=>meta?.categorias?.[c]) : [meta?.total];
    return valores.every(Number.isSafeInteger) ? valores.reduce((total,v)=>total+v,0)/100 : null;
}

function situacaoMetaDespesa(linha) {
    if (linha.meta==null) return 'sem';
    return centavosIndicadores(linha.valorComMeta ?? linha.valor)<=centavosIndicadores(linha.meta) ? 'dentro' : 'fora';
}

function situacaoMetasFinanceiras(receita, despesas, metas, motorista) {
    const situacaoReceita = situacaoMetaFaturamento(receita);
    const meta = metaDespesaVeiculo(despesas[0],metas,[],motorista);
    const situacaoDespesa = situacaoMetaDespesa({meta,valor:despesas.reduce((total,l)=>total+l.valor,0)});
    if (situacaoReceita==='fora' || situacaoDespesa==='fora') return 'fora';
    return situacaoReceita==='dentro' || situacaoDespesa==='dentro' ? 'dentro' : 'sem';
}

const placaIndicador = linha => linha.placa || 'sem';
const tipoVeiculoIndicador = linha => String(linha.tipoId ?? 'sem');
const anoVeiculoIndicador = linha => String(linha.anoFabricacao ?? 'sem');
const situacaoVeiculoIndicador = linha => linha.ativo==null ? 'sem' : linha.ativo ? 'ativo' : 'inativo';
const selecionaIndicador = (selecao,valor) => !selecao.length || selecao.includes(valor);

function veiculoNosFiltrosIndicadores(linha, filtros) {
    return selecionaIndicador(filtros.placa,placaIndicador(linha)) &&
        selecionaIndicador(filtros.tipo,tipoVeiculoIndicador(linha)) &&
        selecionaIndicador(filtros.anoFabricacao,anoVeiculoIndicador(linha)) &&
        selecionaIndicador(filtros.situacao,situacaoVeiculoIndicador(linha));
}

function BarraFiltrosIndicadores({inicio,fim,setInicio,setFim,filtros,mudar,opcoes,limpar,atualizar,
    incluirCategoria,periodoValido,atualizando}) {
    const h = React.createElement;
    const seletor = (nome,campo,pares) =>
        h(FiltroMultiploIndicadores,{key:campo,nome,selecionados:filtros[campo],mudar:v=>mudar(campo,v),opcoes:pares});
    const avancados = [
        ['Tipo de veículo','tipo',opcoes.tipos],
        ['Ano de fabricação','anoFabricacao',opcoes.anos],
        ['Situação do veículo','situacao',SITUACOES_VEICULO_INDICADORES],
        ['Situação das metas','situacaoMetas',SITUACOES_METAS_INDICADORES],
        ...(incluirCategoria ? [['Categoria de despesa','categoria',opcoes.categorias]] : [])
    ];
    const aplicados = avancados.filter(([,campo])=>filtros[campo].length).length;
    return h('div',{className:'card ind-filtros-card'},
        h('div',{className:'ind-filtros-principais'},
            h('label',null,'Competência inicial',h('input',{type:'month',value:inicio,onChange:e=>setInicio(e.target.value)})),
            h('label',null,'Competência final',h('input',{type:'month',value:fim,onChange:e=>setFim(e.target.value)})),
            seletor('Placa','placa',opcoes.placas),
            seletor('Motorista','motorista',opcoes.motoristas)),
        h('details',{className:'ind-filtros-avancados'},
            h('summary',null,h('span',null,'Mais filtros'),
                aplicados>0 && h('span',{className:'ind-filtros-contagem'},aplicados===1?'1 aplicado':aplicados+' aplicados'),
                h('span',{className:'ind-filtros-seta','aria-hidden':true},'⌄')),
            h('div',{className:'ind-filtros-extras'},avancados.map(([nome,campo,pares])=>seletor(nome,campo,pares)))),
        h('div',{className:'ind-acoes'},
            h('button',{type:'button',className:'btn btn-s btn-sm',onClick:limpar},'Limpar filtros'),
            h('button',{type:'button',className:'btn btn-p btn-sm',disabled:!periodoValido||atualizando,
                onClick:atualizar},'Atualizar dados')));
}

function opcoesFiltrosIndicadores(leituras, pagina) {
    const faturamento = leituras.faturamento?.dados?.linhas || [];
    const despesas = leituras.despesas?.dados?.linhas || [];
    const km = leituras.km?.dados;
    const veiculos = [...faturamento,...despesas,...(km?.veiculos || [])];
    const motoristas = [
        ...faturamento.flatMap(l=>l.motoristas || []),
        ...despesas.map(l=>({id:l.motoristaId,nome:l.motorista})),
        ...(km?.linhas || []).flatMap(l=>l.motoristas?.length ? l.motoristas : [{id:'sem',nome:'Sem motorista identificado'}])
    ];
    const ordenar = pares => [...new Map(pares)].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'pt-BR'));
    const custosGerais = ['despesas','resultado'].includes(pagina) && despesas.some(l=>!l.placa);
    return {
        placas:ordenar([...veiculos.filter(l=>l.placa).map(l=>[l.placa,l.placa]),
            ...(custosGerais ? [['sem',nomePlacaDespesa('')]] : [])]),
        motoristas:ordenar(motoristas.map(m=>[m.id,m.id==='sem'?'Sem motorista identificado':m.nome])),
        tipos:ordenar(veiculos.map(l=>[tipoVeiculoIndicador(l),l.tipo || 'Não informado'])),
        anos:ordenar(veiculos.map(l=>[anoVeiculoIndicador(l),l.anoFabricacao ?? 'Não informado'])),
        categorias:ordenar(despesas.map(l=>[l.despesa,l.despesa]))
    };
}

function IndicadoresFrotaPesada() {
    const h = React.createElement;
    const mesAtual = HOJE.slice(0, 7);
    const [inicio,setInicio] = React.useState(mesAtual);
    const [fim,setFim] = React.useState(mesAtual);
    const [ordemMes,setOrdemMes] = React.useState('desc');
    const [paginaIndicador,setPaginaIndicador] = React.useState('faturamento');
    const [filtros,setFiltros] = React.useState(FILTROS_INDICADORES_INICIAIS);
    const [detalhe,setDetalhe] = React.useState(null);
    const [leituras,setLeituras] = React.useState({});
    const [revisao,setRevisao] = React.useState(0);
    const indice = mes=>Number(mes.slice(0,4))*12+Number(mes.slice(5));
    const mesValido = mes=>/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes) && mes<'9999-12';
    const periodoValido = mesValido(inicio) && mesValido(fim) && inicio<=fim && indice(fim)-indice(inicio)<12;
    const chave = [inicio,fim,revisao].join('/');
    const filtrarMetasKm = paginaIndicador==='km' && filtros.situacaoMetas.length>0;
    const fontes = paginaIndicador==='resultado' ? ['faturamento','despesas'] :
        filtrarMetasKm ? ['km','faturamento','despesas'] : [paginaIndicador];
    const atual = fonte => leituras[fonte]?.chave===chave ? leituras[fonte] : null;

    function atualizar() {
        ApiService.limparCache();
        setRevisao(v=>v+1);
    }

    useAtualizacaoPortal(MODULOS_ATUALIZAM_INDICADORES,()=>setRevisao(v=>v+1));
    React.useEffect(()=>{
        if (!periodoValido) return;
        let ativo = true;
        const periodo = {competencia:inicio,ateCompetencia:fim};
        const rotas = {
            faturamento:'/cargas/me?'+new URLSearchParams({modo:'indicadores',...periodo}),
            despesas:'/admin/despesas/indicador?'+new URLSearchParams({modo:'painel',...periodo}),
            km:'/admin/indicadores/km?'+new URLSearchParams(periodo)
        };
        function guardar(fonte, resposta) {
            if (ativo) setLeituras(anteriores=>({...anteriores,[fonte]:{chave,...resposta}}));
        }
        for (const fonte of fontes) {
            ApiService._req('GET',rotas[fonte]).then(dados=>guardar(fonte,{dados}))
                .catch(erro=>guardar(fonte,{erro:erro.message}));
        }
        return ()=>{ativo=false;};
    },[chave,paginaIndicador,periodoValido,filtrarMetasKm]);

    const mudar = (campo,valores) => setFiltros(f=>({...f,[campo]:valores}));
    const filtroPlaca = {placas:filtros.placa,alternar:p=>setFiltros(f=>({...f,
        placa:f.placa.includes(p)?f.placa.filter(id=>id!==p):[...f.placa,p]}))};
    const motorista = filtros.motorista;
    const faturamento = atual('faturamento');
    const base = faturamento?.dados?.linhas || [];
    const barraFiltros = h(BarraFiltrosIndicadores,{
        inicio,fim,setInicio,setFim,filtros,mudar,opcoes:opcoesFiltrosIndicadores(leituras,paginaIndicador),
        limpar:()=>{
            setInicio(mesAtual);
            setFim(mesAtual);
            setFiltros(f=>({...FILTROS_INDICADORES_INICIAIS,categoria:paginaIndicador==='despesas'?[]:f.categoria}));
        },
        atualizar,incluirCategoria:paginaIndicador==='despesas',periodoValido,
        atualizando:fontes.some(fonte=>!atual(fonte))
    });
    const entradaPainel = {inicio,fim,filtros,filtroPlaca,barraFiltros,periodoValido,atualizar};
    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format;
    const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format;
    const mesTexto = mes => mes.slice(5) + '/' + mes.slice(0, 4);
    const estado = situacaoMetaFaturamento;
    const rotulos = { dentro: 'Dentro da meta', fora: 'Fora da meta', sem: 'Sem meta válida' };
    const cores = { dentro: '#218454', fora: '#bd4237', sem: '#65747b' };
    const soma = (itens, campo) => itens.reduce((total, item) => total + item[campo], 0);
    const linhas = base.map(l=>faturamentoDosMotoristas(l,motorista)).filter(l=>l &&
        veiculoNosFiltrosIndicadores(l,filtros) && selecionaIndicador(filtros.situacaoMetas,estado(l)));
    const agrupar = campo => {
        const grupos = new Map();
        for (const linha of linhas) {
            if (!grupos.has(linha[campo])) grupos.set(linha[campo], []);
            grupos.get(linha[campo]).push(linha);
        }
        return [...grupos].map(([nome, itens]) => ({
            nome, faturamento: soma(itens, 'faturamento'), peso: soma(itens, 'peso'),
            meta: itens.every(item => item.meta !== null) ? soma(itens, 'meta') : null
        }));
    };
    const placas = agrupar('placa').sort((a,b) => b.faturamento-a.faturamento);
    const meses = agrupar('mes').sort((a,b) => a.nome.localeCompare(b.nome));
    const linhasPorMes = [...linhas].sort((a,b) => ordemMes === 'asc' ? a.mes.localeCompare(b.mes) : b.mes.localeCompare(a.mes));
    const naMeta = linhas.filter(linha => estado(linha) === 'dentro').length;
    const comMeta = linhas.filter(linha => linha.meta !== null).length;
    const card = (titulo, valor, detalhe, destaque) => h('div',{key:titulo,className:'card ind-kpi' + (destaque?' ind-destaque':'')},
        h('small',{className:'ind-kpi-titulo'},titulo),h('strong',{className:'ind-valor num'},valor),
        h('small',null,detalhe));
    const dataTexto = data => data ? data.slice(8,10)+'/'+data.slice(5,7)+'/'+data.slice(0,4) : '—';
    const nomeMotoristas = linha => (linha.motoristas || []).map(m => m.nome).join(' / ') || 'Sem motorista identificado';
    const paginas = [['faturamento','Faturamento'],['despesas','Despesas'],['km','Km e consumo'],['resultado','Resultado']];
    const estilo = h('style',null,`
        .ind-conteudo{display:grid;gap:14px;min-width:0}.ind-conteudo .card{min-width:0}
        .ind-cabecalho{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:2px 0}
        .ind-cabecalho h2{font-size:23px;line-height:1.3;margin:0 0 4px}
        .ind-cabecalho p{font-size:13px;color:var(--cinza);margin:0;line-height:1.5}
        .ind-periodo{font-size:12px;white-space:nowrap;color:var(--mata);background:#e8f0eb;padding:7px 11px;border-radius:8px;font-variant-numeric:tabular-nums}
        .ind-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
        .ind-kpi{display:grid;align-content:start;gap:4px;min-width:0;padding:9px 12px;border:1px solid var(--linha);box-shadow:0 2px 6px #173f2e08}
        .ind-kpi small{line-height:1.4;font-size:11px;color:var(--cinza)}
        .ind-grafico summary{cursor:pointer;font-weight:700}
        .ind-kpi .ind-kpi-titulo{font-size:12px;font-weight:700;color:inherit}
        .ind-kpi .ind-valor{display:block;font-size:clamp(16px,1.25vw,22px)}
        .ind-valor{font-size:clamp(19px,1.45vw,25px);font-weight:800;line-height:1.3;overflow-wrap:anywhere}
        .ind-destaque{background:#edf5ef;border-color:#c1d6c9;color:var(--mata)}
        
        .ind-filtros-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 14px;align-items:start;padding:14px}
        .ind-filtros-principais{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;grid-column:1/-1}
        .ind-filtros-card label,.ind-filtros label{margin:0;min-width:0;text-transform:none;letter-spacing:0;font-size:11px;line-height:1.4}
        .ind-filtros-card select,.ind-filtros-card input,.ind-filtros select,.ind-filtros input{margin-top:5px;min-width:0;max-width:100%;font-size:13px;height:40px;padding:8px 10px}
        .ind-filtros-avancados{min-width:0}
        .ind-filtros-avancados>summary{display:flex;align-items:center;gap:8px;cursor:pointer;list-style:none;width:fit-content;min-height:36px;color:var(--mata);font-size:12px;font-weight:700}
        .ind-filtros-avancados>summary::-webkit-details-marker{display:none}
        .ind-filtros-seta{display:inline-block;transition:transform .15s}
        .ind-filtros-avancados[open] .ind-filtros-seta{transform:rotate(180deg)}
        .ind-filtros-contagem{font-size:10px;background:#e8f0eb;border-radius:99px;padding:3px 7px;font-weight:600}
        .ind-filtros-extras{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding-top:9px}
        .ind-filtros{display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:12px;align-items:end}
        .ind-acoes{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;grid-column:1/-1}
        .ind-filtros-card>.ind-acoes{grid-column:2;align-self:start}
        .ind-filtros-card>.ind-acoes .btn{min-height:36px;font-size:12px}
        .ind-tabela{overflow-x:auto}.ind-tabela td{vertical-align:top}.ind-tabela th{white-space:nowrap}
        .ind-legenda{display:flex;align-items:center;gap:8px 18px;flex-wrap:wrap;font-size:11px;color:var(--cinza)}
        .ind-legenda span{display:inline-flex;align-items:center;gap:6px}
        .ind-legenda i{width:8px;height:8px;border-radius:50%;display:inline-block}
        .ind-legenda small{margin-left:auto;font-size:11px}
        .ind-graficos{display:grid;align-items:start;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
        .ind-coluna-graficos{display:flex;flex-direction:column;gap:14px;min-width:0}
        .ind-filtro-multiplo{min-width:0}
        .ind-filtro-nome{display:block;font-size:11px;line-height:1.4;color:var(--cinza)}
        .ind-seletor{position:relative;margin-top:5px}
        .ind-seletor>summary{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:40px;
            list-style:none;cursor:pointer;border:1px solid var(--linha);border-radius:10px;padding:8px 10px;
            background:var(--branco);font-size:13px}
        .ind-seletor>summary::-webkit-details-marker{display:none}
        .ind-seletor>summary>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ind-seletor-painel{position:absolute;top:calc(100% + 4px);left:0;width:100%;z-index:12;
            background:var(--branco);border:1px solid var(--linha);border-radius:10px;
            box-shadow:0 8px 24px #173f2e24;padding:8px;display:grid;gap:6px}
        .ind-seletor-lista{display:grid;overflow:auto;max-height:220px}
        .ind-seletor-painel .ind-seletor-lista label{display:flex;align-items:center;gap:7px;font-size:12px;
            min-height:34px;padding:4px;text-transform:none;letter-spacing:0;cursor:pointer}
        .ind-seletor-lista label:hover{background:#edf5ef}
        .ind-conteudo .ind-seletor-lista input[type=checkbox]{width:16px;height:16px;min-height:16px;
            margin:0;padding:0;flex:none;accent-color:var(--mata)}
        .ind-seletor-painel input[type=search]{width:100%;margin:0}
        @media(max-width:620px){.ind-seletor>summary{min-height:44px;font-size:16px}}
        .ind-grafico summary{font-size:15px;line-height:1.4}
        .ind-barra{height:10px;border-radius:10px;background:#e9eeea}
        .ind-barra>span{display:block;height:100%;border-radius:inherit}
        .ind-ranking-rolagem{max-height:280px;overflow:auto;margin-top:8px}
        .ind-ranking-tabela{width:100%;table-layout:fixed;font-size:12px}
        .ind-ranking-tabela th{position:sticky;top:0;z-index:1;background:var(--branco)}
        .ind-ranking-tabela :is(th,td){padding:6px 8px}
        .ind-ranking-tabela th:first-child{width:30%}
        .ind-ranking-tabela td:first-child{overflow-wrap:anywhere}
        .ind-ranking-medida{display:grid;grid-template-columns:minmax(0,180px) max-content;align-items:center;justify-content:space-between;gap:6px}
        .ind-ranking-medida .num{text-align:right;white-space:nowrap}
        .ind-ordenar-data{display:inline-flex;gap:5px;align-items:center;color:var(--mata);font:inherit;text-transform:inherit;cursor:pointer;padding:3px 2px}
        .ind-ordenar-data:hover{text-decoration:underline}
        @media(max-width:620px){.ind-ranking-tabela th:first-child{width:39%}.ind-ranking-tabela :is(th,td){padding:5px}.ind-ranking-medida{grid-template-columns:1fr;gap:4px}.ind-ranking-medida .num{text-align:left}}
        .ind-grafico-dados{max-height:280px;overflow-y:auto;display:grid;gap:3px;margin-top:10px}
        .ind-grafico-linha{display:grid;grid-template-columns:82px minmax(24px,1fr) minmax(112px,auto);gap:10px;align-items:center;width:100%;padding:7px 0;text-align:left;color:inherit;font-size:12px}
        .ind-placa-botao{padding:6px 8px;border-radius:6px;color:var(--mata);font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:nowrap;cursor:pointer}
        button:is(.ind-grafico-linha,.ind-despesa-barra-linha,.ind-resultado-linha){width:100%;text-align:left;color:inherit;border-radius:6px;cursor:pointer}
        button:is(.ind-grafico-linha,.ind-despesa-barra-linha,.ind-resultado-linha,.ind-placa-botao):hover{background:#f5f8f5}
        button:is(.ind-grafico-linha,.ind-despesa-barra-linha,.ind-resultado-linha,.ind-placa-botao)[aria-pressed=true]{background:#e8f0eb}
        button:is(.ind-grafico-linha,.ind-despesa-barra-linha,.ind-resultado-linha,.ind-placa-botao):focus-visible{outline:2px solid var(--mata);outline-offset:-2px}
        @media(min-width:1500px){.ind-kpis{grid-template-columns:repeat(6,minmax(0,1fr))}}
        @media(max-width:1000px){.ind-filtros-principais{grid-template-columns:repeat(2,minmax(0,1fr))}.ind-filtros-extras{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:850px){.ind-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ind-graficos{grid-template-columns:1fr}}
        @media(max-width:620px){
            .ind-cabecalho{align-items:flex-start;flex-direction:column;gap:8px}.ind-cabecalho h2{font-size:20px}
            .ind-filtros-card{grid-template-columns:1fr}.ind-filtros-card>.ind-acoes{grid-column:1;justify-content:flex-start}
            .ind-filtros-card select,.ind-filtros-card input{font-size:16px;min-height:44px}
            .ind-filtros-card>.ind-acoes .btn{min-height:44px}.ind-legenda small{margin-left:0;width:100%}
        }
        @media(max-width:480px){.ind-filtros{grid-template-columns:1fr}.ind-grafico-linha{grid-template-columns:72px minmax(12px,1fr) minmax(100px,auto);font-size:12px}.ind-valor{font-size:20px}}
        @media(max-width:360px){.ind-filtros-principais,.ind-filtros-extras{grid-template-columns:1fr}.ind-valor{font-size:18px}}
    `);
    const navegacao = h('nav',{className:'subtabs','aria-label':'Indicadores da frota pesada'},paginas.map(([id,nome]) =>
        h('button',{key:id,type:'button',className:'subtab'+(paginaIndicador===id?' on':''),'aria-pressed':paginaIndicador===id,
            onClick:()=>{
                if(id!==paginaIndicador && filtros.placa.includes('sem')) mudar('placa',filtros.placa.filter(p=>p!=='sem'));
                setPaginaIndicador(id);
                setDetalhe(null);
            }},nome)));
    if (detalhe) return h('section',{className:'ind-conteudo'},estilo,navegacao,
        h(DetalheIndicadoresFrota,{linha:detalhe,motorista,revisao,onVoltar:()=>setDetalhe(null)}));
    if (paginaIndicador === 'despesas') {
        return h('section', {className:'ind-conteudo'}, estilo, navegacao, h(IndicadorDespesas,{...entradaPainel,atual:atual('despesas')}));
    }
    if (paginaIndicador === 'resultado') {
        return h('section',{className:'ind-conteudo'},estilo,navegacao,h(IndicadorResultadoFrota,{...entradaPainel,
            receita:atual('faturamento'),despesas:atual('despesas'),revisao}));
    }
    if (paginaIndicador === 'km') {
        let km = atual('km');
        let situacoesMetas = null;
        if (filtrarMetasKm) {
            const faturamento = atual('faturamento');
            const despesas = atual('despesas');
            const erro = km?.erro || faturamento?.erro || despesas?.erro;
            if (erro) km = {erro};
            else if (!faturamento?.dados || !despesas?.dados) km = null;
            else {
                const metas = new Map((despesas.dados.metas || []).map(m=>[m.tipoId,m]));
                situacoesMetas = new Map(cruzarResultadoFrota(faturamento.dados.linhas,despesas.dados.linhas)
                    .map(l=>[l.id,situacaoMetasFinanceiras(faturamentoDosMotoristas(l.receita,motorista),l.despesas,metas,motorista)]));
            }
        }
        return h('section',{className:'ind-conteudo'},estilo,navegacao,
            h(IndicadorKmConsumo,{...entradaPainel,atual:km,situacoesMetas}));
    }

    function grafico(titulo, itens, campo, formato, porPlaca = false) {
        const max = Math.max(1,...itens.map(item=>item[campo]));
        return h('details',{className:'card ind-grafico'},h('summary',null,titulo),
            h('div',{className:'ind-grafico-dados'},itens.map(item=>{
                const nome = itens === meses ? mesTexto(item.nome) : item.nome;
                const cor = campo === 'peso' ? '#267a70' : cores[estado(item)];
                const conteudo = [h('span',{key:'nome',style:{minWidth:66,fontWeight:700}},nome),
                    h('span',{key:'barra','aria-hidden':true,style:{flex:1,height:12,borderRadius:10,background:'#e9eeea'}},
                        h('span',{style:{display:'block',height:'100%',width:Math.max(0,item[campo]/max*100)+'%',background:cor,borderRadius:10}})),
                    h('span',{key:'valor',style:{minWidth:105,textAlign:'right',fontVariantNumeric:'tabular-nums'}},formato(item[campo]))];
                return h(porPlaca?'button':'div',{key:item.nome,
                    ...(porPlaca?acaoFiltroPlaca(filtroPlaca,item.nome):{}),
                    title:campo==='faturamento' ? (item.meta===null?'Sem meta válida':'Meta '+moeda(item.meta)) : undefined,
                    className:'ind-grafico-linha'},conteudo);
            })));
    }

    return h('section',{className:'ind-conteudo'},estilo,navegacao,
        h('header',{className:'ind-cabecalho'},
            h('div',null,h('h2',null,'Faturamento da frota pesada'),
                h('p',null,'Receita, volume transportado e metas do período selecionado.')),
            h('span',{className:'ind-periodo'},periodoValido ? mesTexto(inicio)+' — '+mesTexto(fim) : 'Período a definir')),
        barraFiltros,
        !periodoValido && h('p',{className:'aviso-box'},'Selecione um intervalo válido de até 12 competências.'),
        periodoValido && !faturamento && h('p',{role:'status'},'Carregando indicadores…'),
        faturamento?.erro && h('p',{className:'aviso-box',role:'alert'},faturamento.erro),
        faturamento?.dados && h(React.Fragment,null,
            motorista.length > 0 && h('div',{className:'aviso-box'},'Exibindo as cargas dos motoristas selecionados no período, comparadas à meta mensal cadastrada para o tipo de veículo. A meta é integral, sem rateio pelo período trabalhado.'),
            h('div',{className:'ind-kpis'},
                card('Faturamento total',moeda(soma(linhas,'faturamento')),placas.length+(placas.length===1?' placa com cargas':' placas com cargas'),true),
                card('Peso transportado',numero(soma(linhas,'peso'))+' t','Total no filtro'),
                card('Faturamento médio',placas.length?moeda(soma(linhas,'faturamento')/linhas.length):'—','Por placa com carga, por mês'),
                card('Peso médio',placas.length?numero(soma(linhas,'peso')/linhas.length)+' t':'—','Por placa com carga, por mês'),
                card('Cargas',numero(soma(linhas,'cargas')),'Total no filtro'),
                card('Meta atingida',naMeta+' / '+comMeta,'Placas por mês com meta válida')),
            linhas.length === 0 ? h('p',{className:'aviso-box'},'Nenhuma carga para os filtros selecionados.') :
            h(React.Fragment,null,
                h('div',{className:'ind-legenda'},
                    Object.entries(rotulos).map(([id,rotulo])=>h('span',{key:id},h('i',{'aria-hidden':true,style:{background:cores[id]}}),rotulo)),
                    h('small',null,'Clique em uma placa no gráfico para filtrar.')),
                h('div',{className:'ind-graficos'},
                    h('div',{className:'ind-coluna-graficos'},
                        grafico('Faturamento por placa',placas,'faturamento',moeda,true),
                        grafico('Peso transportado por placa',placas,'peso',v=>numero(v)+' t',true)),
                    h('div',{className:'ind-coluna-graficos'},
                        grafico('Faturamento total por mês',meses,'faturamento',moeda),
                        grafico('Peso total por mês',meses,'peso',v=>numero(v)+' t'))),
                h(RankingMotoristasIndicadores,{linhas,moeda,numero,estado,cores,rotulos}),
                h('details',{className:'card ind-tabela',style:{marginTop:16}},
                    h('summary',{style:{cursor:'pointer',fontWeight:700}},'Conferir valores por placa e mês ('+linhas.length+')'),
                    h('table',null,h('thead',null,h('tr',null,['Mês','Placa','Motorista(s) nas cargas','Ano fab.','Tipo','Cargas','Peso (t)','Faturamento','Meta','Diferença','Situação','Ações']
                        .map(t=>t==='Mês'
                            ? cabecalhoOrdenacaoData(t, ordemMes, () => setOrdemMes(v => v === 'asc' ? 'desc' : 'asc'))
                            : h('th',{key:t,scope:'col'},t)))),
                        h('tbody',null,linhasPorMes.map(l=>h('tr',{key:l.mes+'/'+l.placa},
                            [mesTexto(l.mes),botaoPlacaIndicadores(filtroPlaca,l.placa),
                                h('span',{title:(l.motoristas||[]).map(m=>m.nome+': cargas de '+dataTexto(m.inicio)+' a '+dataTexto(m.fim)).join(' | ')},nomeMotoristas(l)),
                                l.anoFabricacao || '—',l.tipo,l.cargas,numero(l.peso),moeda(l.faturamento),l.meta===null?'—':moeda(l.meta),
                                l.meta===null?'—':moeda(l.faturamento-l.meta)].map((v,i)=>h('td',{key:i},v)),
                            h('td',{style:{color:cores[estado(l)],fontWeight:700}},rotulos[estado(l)]),
                            h('td',null,h('button',{type:'button',className:'btn btn-s btn-sm',onClick:()=>setDetalhe(l)},'Detalhar'))))))))));
}


function agruparMotoristasIndicadores(linhas) {
    const grupos = new Map();
    for (const linha of linhas) {
        for (const motorista of linha.motoristas || []) {
            if (!grupos.has(motorista.id)) grupos.set(motorista.id, {
                id: motorista.id, nome: motorista.nome, faturamento: 0, peso: 0, meta: 0
            });
            const grupo = grupos.get(motorista.id);
            grupo.faturamento += motorista.faturamento;
            grupo.peso += motorista.peso;
            // Mesma meta integral por placa/mês usada no filtro por motorista.
            grupo.meta = grupo.meta === null || linha.meta == null ? null : grupo.meta + linha.meta;
        }
    }
    return [...grupos.values()].sort((a, b) =>
        b.faturamento - a.faturamento || a.nome.localeCompare(b.nome, 'pt-BR'));
}

function RankingMotoristasIndicadores({ linhas, moeda, numero, estado, cores, rotulos }) {
    const h = React.createElement;
    const ranking = agruparMotoristasIndicadores(linhas);
    const medidas = [
        ['faturamento', 'Faturamento', moeda],
        ['peso', 'Peso', peso => numero(peso) + ' t']
    ].map(([campo, rotulo, formatar]) => ({
        campo, rotulo, formatar, max: Math.max(0, ...ranking.map(m => m[campo]))
    }));
    return h('details', { className: 'card ind-grafico' },
        h('summary', null, 'Faturamento e peso transportado por motorista'),
        h('div', { className: 'ind-ranking-rolagem' }, h('table', { className: 'ind-ranking-tabela' },
            h('thead', null, h('tr', null, ['Motorista', ...medidas.map(m => m.rotulo)].map(rotulo =>
                h('th', { key: rotulo, scope: 'col' }, rotulo)))),
            h('tbody', null, ranking.map(motorista => h('tr', { key: motorista.id },
                h('td', null, h('strong', null, motorista.nome)),
                medidas.map(m => {
                    const valor = motorista[m.campo];
                    const largura = m.max > 0 ? Math.max(0, valor / m.max * 100) : 0;
                    const situacao = m.campo === 'faturamento' ? estado(motorista) : 'sem';
                    const meta = situacao === 'sem' ? rotulos.sem : rotulos[situacao] + ' · Meta ' + moeda(motorista.meta);
                    return h('td', { key: m.campo }, h('div', { className: 'ind-ranking-medida', title: meta },
                        h('span', { className: 'ind-barra', 'aria-hidden': true },
                            h('span', { style: { width: largura + '%', background: cores[situacao] } })),
                        h('span', { className: 'num', 'aria-label': m.formatar(valor) + ' · ' + meta }, m.formatar(valor))));
                })))))));
}

function DetalheIndicadoresFrota({linha,motorista,revisao,onVoltar}) {
    const h = React.createElement;
    const [busca,setBusca] = React.useState(''), [produto,setProduto] = React.useState([]);
    const [dataDe,setDataDe] = React.useState(''), [dataAte,setDataAte] = React.useState('');
    const [ordemData,setOrdemData] = React.useState('desc');
    const [paginacao,setPaginacao] = React.useState({chave:'',numero:1});
    const [resultado,setResultado] = React.useState(null);
    const parametros = new URLSearchParams({modo:'detalhe-indicadores',competencia:linha.mes,ateCompetencia:linha.mes,
        placa:linha.placa,busca:busca.trim(),dataDe,dataAte,ordemData});
    motorista.forEach(id=>parametros.append('motorista',id));
    produto.forEach(nome=>parametros.append('produto',nome));
    const consulta = parametros.toString();
    const pagina = paginacao.chave===consulta ? paginacao.numero : 1;
    const chave = consulta+'&pagina='+pagina+'|'+revisao;
    React.useEffect(()=>{
        let ativo = true;
        const timer = setTimeout(()=>ApiService._req('GET','/cargas/me?'+consulta+'&pagina='+pagina)
            .then(dados=>{if(ativo)setResultado({chave,dados});})
            .catch(erro=>{if(ativo)setResultado({chave,erro:erro.message});}),250);
        return ()=>{ativo=false;clearTimeout(timer);};
    },[chave]);
    const atual = resultado?.chave===chave ? resultado : null, dados = atual?.dados;
    const moeda = v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v);
    const numero = v=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(v);
    const campo = (nome,elemento)=>h('label',null,nome,elemento);
    const nomes = (linha.motoristas||[]).map(m=>m.nome).join(' / ') || 'Sem motorista identificado';
    const mudarPagina = numero=>setPaginacao({chave:consulta,numero});
    return h(React.Fragment,null,
        h('div',{className:'row',style:{flexWrap:'wrap'}},
            h('button',{type:'button',className:'btn btn-s btn-sm',onClick:onVoltar},'← Voltar aos indicadores'),
            h('div',null,h('h2',null,'Cargas da placa '+linha.placa),h('p',{className:'muted'},
                linha.mes.slice(5)+'/'+linha.mes.slice(0,4)+' · '+linha.tipo),h('p',null,nomes))),
        h('div',{className:'card ind-filtros'},
            campo('Buscar cargas',h('input',{type:'search',value:busca,maxLength:120,
                onChange:e=>setBusca(e.target.value),placeholder:'NF, placa, rota, produto ou motorista'})),
            h(FiltroMultiploIndicadores,{nome:'Produto',selecionados:produto,mudar:setProduto,
                opcoes:(resultado?.dados?.produtos||[]).map(p=>[p,p])}),
            campo('Data inicial',h('input',{type:'date',value:dataDe,onChange:e=>setDataDe(e.target.value)})),
            campo('Data final',h('input',{type:'date',value:dataAte,onChange:e=>setDataAte(e.target.value)})),
            h('div',{className:'ind-acoes'},h('button',{className:'btn btn-s btn-sm',type:'button',onClick:()=>{setBusca('');setProduto([]);setDataDe('');setDataAte('');}},'Limpar filtros do detalhe'))),
        !atual && h('p',{role:'status'},'Carregando cargas…'),
        atual?.erro && h('p',{className:'aviso-box',role:'alert'},atual.erro),
        dados && h(React.Fragment,null,
            h('div',{className:'ind-kpis'},[['Cargas',dados.totais.quantidade],['Peso transportado',numero(dados.totais.peso)+' t'],['Frete total',moeda(dados.totais.frete)]]
                .map(([titulo,valor])=>h('div',{className:'card ind-kpi',key:titulo},h('small',null,titulo),h('div',{className:'ind-valor num'},valor)))),
            h('div',{className:'card ind-tabela'},h('table',null,
                h('thead',null,h('tr',null,['Data','Placa','Motorista','Origem','Destino','Produto','NF','Peso (t)','Frete/t','Frete'].map(t=>t==='Data'
                    ? cabecalhoOrdenacaoData(t, ordemData, () => setOrdemData(v => v === 'asc' ? 'desc' : 'asc'))
                    : h('th',{key:t,scope:'col'},t)))),
                h('tbody',null,dados.cargas.map(c=>h('tr',{key:c.id},
                    [c.data.slice(8,10)+'/'+c.data.slice(5,7)+'/'+c.data.slice(0,4),c.placa,c.motorista,c.origem||'—',c.destino||'—',c.produto||'—',c.nota||'—',
                        numero(c.peso),c.peso>0?moeda(c.freteTotal/c.peso):'—',moeda(c.freteTotal)]
                        .map((valor,i)=>h('td',{key:i,className:i>=7?'td-num num':undefined},valor)))),
                    !dados.cargas.length && h('tr',null,h('td',{colSpan:10},'Nenhuma carga encontrada para os filtros selecionados.'))),
                h('tfoot',null,h('tr',null,h('td',{colSpan:7},'Total do filtro · '+dados.totais.quantidade+' cargas'),
                    h('td',{className:'td-num num'},numero(dados.totais.peso)),h('td'),h('td',{className:'td-num num'},moeda(dados.totais.frete))))),
                h('div',{className:'row',style:{marginTop:14,flexWrap:'wrap'}},
                    h('button',{type:'button',className:'btn btn-s btn-sm',disabled:pagina===1,onClick:()=>mudarPagina(pagina-1)},'Anterior'),
                    h('span',null,'Página '+pagina+' de '+Math.max(1,Math.ceil(dados.totais.quantidade/dados.tamanho))),
                    h('button',{type:'button',className:'btn btn-s btn-sm',disabled:pagina*dados.tamanho>=dados.totais.quantidade,onClick:()=>mudarPagina(pagina+1)},'Próxima')))));
}

const moedaDespesa = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'}).format;
const competenciaDespesa = mes => mes.slice(5) + '/' + mes.slice(0,4);
const nomePlacaDespesa = placa => placa || 'Geral / sem placa';

function IndicadorDespesas({ filtros,filtroPlaca,barraFiltros,periodoValido:valido,atual }) {
    const h = React.createElement;
    const {categoria:despesa,motorista} = filtros;
    const [detalhe,setDetalhe] = React.useState(null);
    const [ordem,setOrdem] = React.useState('desc');
    const base = atual?.dados?.linhas || [];
    const metas = new Map((atual?.dados?.metas || []).map(m=>[m.tipoId,m]));
    const contextoBase = base.filter(l=>veiculoNosFiltrosIndicadores(l,filtros) &&
        selecionaIndicador(motorista,l.motoristaId));
    const candidatas = despesa.length ? contextoBase.filter(l=>despesa.includes(l.despesa)) : contextoBase;
    const soma = itens => itens.reduce((v,l)=>v+l.valor,0);
    function agrupar(itens, chave) {
        const grupos = new Map();
        for (const linha of itens) {
            const id = chave(linha);
            if (!grupos.has(id)) grupos.set(id,[]);
            grupos.get(id).push(linha);
        }
        return grupos;
    }
    function consolidarPlacaMes(itens, categorias) {
        return [...agrupar(itens,chavePlacaMesIndicadores).values()].map(grupo=>({
            ...grupo[0], valor:soma(grupo), meta:metaDespesaVeiculo(grupo[0],metas,categorias,motorista),
            quantidade:grupo.reduce((n,l)=>n+l.quantidade,0)
        }));
    }
    const placasMes = consolidarPlacaMes(candidatas,despesa)
        .filter(l=>selecionaIndicador(filtros.situacaoMetas,situacaoMetaDespesa(l)));
    const chavesFiltradas = new Set(placasMes.map(chavePlacaMesIndicadores));
    const corresponde = l=>chavesFiltradas.has(chavePlacaMesIndicadores(l));
    const linhas = filtros.situacaoMetas.length ? candidatas.filter(corresponde) : candidatas;
    const contexto = filtros.situacaoMetas.length ? contextoBase.filter(corresponde) : contextoBase;
    const total = soma(linhas);
    const totalContexto = soma(contexto);
    const percentual = new Intl.NumberFormat('pt-BR', {
        style:'percent',minimumFractionDigits:1,maximumFractionDigits:2
    }).format;
    const participacao = valor => Math.round(Math.abs(totalContexto)*100) > 0
        ? percentual(valor/totalContexto) : '—';
    const veiculosMes = placasMes.filter(l=>l.placa);
    function comparar(itens, media) {
        const divisor = media ? itens.length : 1;
        return {valor:soma(itens)/divisor,meta:itens.every(l=>l.meta!==null)
            ? itens.reduce((s,l)=>s+l.meta,0)/divisor : null};
    }
    const porMes = [...agrupar(placasMes,l=>l.mes)].sort(([a],[b])=>a.localeCompare(b));
    const gruposVeiculo = [...agrupar(veiculosMes,l=>l.placa)];
    const porVeiculo = gruposVeiculo.map(([nome,itens])=>({nome,...comparar(itens,true)}))
        .sort((a,b)=>b.valor-a.valor);
    const totalVeiculo = gruposVeiculo.map(([nome,itens])=>({nome,...comparar(itens,false)}))
        .sort((a,b)=>b.valor-a.valor);
    const porAno = [...agrupar(veiculosMes,l=>l.anoFabricacao ?? 'Não informado')]
        .map(([nome,itens])=>({nome,...comparar(itens,false)})).sort((a,b)=>b.valor-a.valor);
    const mediasMes = porMes.flatMap(([mes,itens])=>{
        const comPlaca = itens.filter(l=>l.placa);
        return comPlaca.length ? [{nome:competenciaDespesa(mes),...comparar(comPlaca,true)}] : [];
    });
    const totaisMes = porMes.map(([mes,itens])=>({nome:competenciaDespesa(mes),...comparar(itens,false)}));
    const porCategoria = [...agrupar(linhas,l=>l.despesa)]
        .map(([nome,itens])=>{
            const despesasPorPlacaMes = consolidarPlacaMes(itens,[nome]);
            const comMeta = despesasPorPlacaMes.filter(l=>l.meta!==null);
            return {
                nome,valor:soma(despesasPorPlacaMes),
                valorComMeta:soma(comMeta),
                meta:comMeta.length ? comMeta.reduce((total,l)=>total+l.meta,0) : null,
                comparacaoParcial:comMeta.length>0 && comMeta.length<despesasPorPlacaMes.length
            };
        })
        .sort((a,b)=>b.valor-a.valor);
    const pendentes = [...agrupar(linhas.filter(l=>l.conta!==null),l=>l.conta)].map(([conta,itens])=>[
        conta,conta,itens[0].descricao || '—',moedaDespesa(soma(itens)),
        h('span',{className:'muted'},'NÃO CADASTRADO')
    ]);
    const situacao = l=>l.meta===null ? null : situacaoMetaDespesa(l)==='dentro';
    const cor = l=>situacao(l)===null ? '#65747b' : situacao(l) ? '#218454' : '#bd4237';
    function grafico(titulo,itens,{exibirParticipacao = false,porPlaca = false} = {}) {
        const max = Math.max(1,...itens.map(l=>Math.abs(l.valor)));
        return h('details',{className:'card ind-grafico'},
            h('summary',null,titulo),
            itens.length ? h('div',{className:'ind-grafico-dados'},itens.map(l=>{
                let legenda = l.meta===null ? 'Sem meta aplicável' :
                    (situacao(l) ? 'Dentro da meta' : 'Fora da meta') + ' · Meta ' + moedaDespesa(l.meta);
                if (l.comparacaoParcial) {
                    legenda += ' · Com meta: ' + moedaDespesa(l.valorComMeta) +
                        ' · Sem meta: ' + moedaDespesa(l.valor-l.valorComMeta);
                }
                return h(porPlaca?'button':'div',{key:l.nome,className:'ind-despesa-barra-linha',title:legenda,
                    ...(porPlaca?acaoFiltroPlaca(filtroPlaca,l.nome):{})},
                    h('span',null,l.nome,l.comparacaoParcial && h('small',{className:'muted ind-despesa-meta-parcial'},'Meta parcial')),
                    h('span',{className:'ind-barra','aria-hidden':true},
                        h('span',{style:{width:Math.abs(l.valor)/max*100+'%',background:cor(l)}})),
                    h('span',{className:'ind-despesa-valores'},
                        h('strong',{className:'num'},moedaDespesa(l.valor)),
                        exibirParticipacao && h('span',{className:'ind-despesa-percentual num',
                            title:'Participação no total dos demais filtros'},participacao(l.valor))));
            })) : h('p',{className:'muted'},'Nenhum lançamento neste recorte.'));
    }
    if (detalhe) return h(DetalheIndicadorDespesas,{linha:detalhe,despesa,motorista,onVoltar:()=>setDetalhe(null)});
    const linhasOrdenadas = [...placasMes].sort((a,b)=>(ordem==='asc'?1:-1)*a.mes.localeCompare(b.mes) ||
        a.placa.localeCompare(b.placa));
    return h(React.Fragment,null,
        h('style',null,`
            .ind-despesas-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}
            .ind-despesa-barra-linha{display:grid;grid-template-columns:minmax(74px,1fr) minmax(16px,2fr) max-content;
                align-items:center;gap:8px;padding:5px 0;font-size:12px}
            .ind-despesa-meta-parcial{display:block;font-size:11px}
            .ind-despesa-valores{display:flex;justify-content:flex-end;align-items:center;gap:8px;white-space:nowrap}
            .ind-despesa-percentual{min-width:54px;text-align:right;font-size:11px;color:var(--cinza)}
            @media(max-width:850px){.ind-despesas-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
            @media(max-width:480px){
                .ind-despesa-barra-linha{grid-template-columns:minmax(0,1fr) max-content;gap:4px 8px}
                .ind-despesa-barra-linha>.ind-barra{grid-row:2;grid-column:1/-1}
                .ind-despesa-valores{grid-column:2;grid-row:1}
                .ind-despesa-percentual{min-width:0}
            }`),
        h('header',{className:'ind-cabecalho'},h('h2',null,'Despesas da frota')),
        barraFiltros,
        motorista.length>0 && filtros.situacaoMetas.length>0 && h('p',{className:'muted'},
            'As metas de despesas são por veículo. No recorte por motorista, a situação é “Sem meta aplicável”.'),
        !valido && h('p',{role:'alert'},'Selecione um intervalo válido de até 12 competências.'),
        valido && !atual && h('p',{role:'status'},'Carregando despesas…'),
        atual?.erro && h('p',{role:'alert',className:'erro-box'},atual.erro),
        atual?.dados && h('div',{className:'ind-kpis ind-despesas-kpis'},[
            ['Despesa total',moedaDespesa(total)],
            ['Veículos com despesas',new Set(veiculosMes.map(l=>l.placa)).size],
            ['Custo médio por placa/mês',veiculosMes.length?moedaDespesa(soma(veiculosMes)/veiculosMes.length):'—'],
            ['% da despesa no total',participacao(total),!despesa.length ? 'Todas as categorias' : despesa.length===1 ? despesa[0] : despesa.length+' categorias selecionadas']
        ].map(([nome,valor,detalhe],i)=>h('div',{
            key:nome,className:'card ind-kpi'+(i===3&&despesa.length?' ind-destaque':'')
        },h('small',{className:'ind-kpi-titulo'},nome),h('strong',{className:'ind-valor num'},valor),
            detalhe && h('small',{title:'Base do percentual: '+moedaDespesa(totalContexto)},detalhe)))),
        atual?.dados && (!linhas.length ? h('p',{className:'aviso-box'},'Nenhuma despesa nos filtros selecionados.') :
            h(React.Fragment,null,
                h('div',{className:'ind-legenda'},[['#218454','Dentro da meta'],['#bd4237','Fora da meta'],['#65747b','Sem meta aplicável']]
                    .map(([cor,rotulo])=>h('span',{key:rotulo},h('i',{style:{background:cor},'aria-hidden':true}),rotulo)),
                    h('small',null,'A média considera placas com lançamentos no mês.')),
                h('div',{className:'ind-graficos'},
                    h('div',{className:'ind-coluna-graficos'},
                        grafico('Custo médio mensal por veículo',porVeiculo,{porPlaca:true}),
                        grafico('Custo médio por veículo em cada mês',mediasMes),
                        grafico('Custo total por categoria',porCategoria,{exibirParticipacao:true})),
                    h('div',{className:'ind-coluna-graficos'},
                        grafico('Custo total por veículo',totalVeiculo,{porPlaca:true}),
                        grafico('Custo total por mês',totaisMes),
                        grafico('Custo por ano de fabricação',porAno))),
                h('details',{className:'card ind-tabela'},
                    h('summary',null,'Conferir despesas por placa e mês ('+placasMes.length+')'),
                    h('table',null,h('thead',null,h('tr',null,
                        cabecalhoOrdenacaoData('Mês',ordem,()=>setOrdem(v=>v==='asc'?'desc':'asc')),
                        ['Placa','Tipo','Ano fab.','Lançamentos','Despesa total','Meta','Situação','Ações']
                            .map(t=>h('th',{key:t,scope:'col'},t)))),
                        h('tbody',null,linhasOrdenadas.map(l=>h('tr',{key:l.placa+'/'+l.mes},
                            ...[competenciaDespesa(l.mes),botaoPlacaIndicadores(filtroPlaca,placaIndicador(l),nomePlacaDespesa(l.placa)),l.tipo||'—',l.anoFabricacao??'—',l.quantidade,
                                moedaDespesa(l.valor),l.meta===null?'—':moedaDespesa(l.meta)].map((v,i)=>h('td',{key:i},v)),
                            h('td',{style:{color:cor(l),fontWeight:700}},l.meta===null?'Sem meta':situacao(l)?'Dentro da meta':'Fora da meta'),
                            h('td',null,h('button',{className:'btn btn-s btn-sm',type:'button',onClick:()=>setDetalhe(l)},'Detalhar'))))))),
                pendentes.length>0 && h('details',{className:'card ind-tabela'},
                    h('summary',null,'Contas sem classificação ('+pendentes.length+')'),
                    h('p',null,'Vincule as contas em Cadastros → Despesas e clique em Atualizar dados.'),
                    tabelaIndicadorDespesas(['Código da conta','Descrição da conta','Total','Motivo'],pendentes)))));
}

function tabelaIndicadorDespesas(titulos, linhas) {
    const h = React.createElement;
    return h('div',{className:'ind-tabela'},h('table',null,
        h('thead',null,h('tr',null,titulos.map(t=>typeof t==='string'?h('th',{key:t,scope:'col'},t):t))),
        h('tbody',null,linhas.map(([id,...campos])=>h('tr',{key:id},
            campos.map((campo,i)=>h('td',{key:i},campo)))))));
}

function DetalheIndicadorDespesas({linha,despesa,motorista,onVoltar}) {
    const h = React.createElement;
    const [busca,setBusca] = React.useState('');
    const [ordemData,setOrdemData] = React.useState('desc');
    const [paginacao,setPaginacao] = React.useState({filtro:'',pagina:1});
    const [resultado,setResultado] = React.useState(null);
    const parametros = new URLSearchParams({modo:'detalhe',competencia:linha.mes,placa:linha.placa,
        busca:busca.trim(),ordemData});
    despesa.forEach(nome=>parametros.append('despesa',nome));
    motorista.forEach(id=>parametros.append('motorista',id));
    const filtro = parametros.toString();
    const pagina = filtro===paginacao.filtro ? paginacao.pagina : 1;
    const chave = filtro+'&pagina='+pagina;
    React.useEffect(()=>{
        let ativo=true;
        const timer=setTimeout(()=>ApiService._req('GET','/admin/despesas/indicador?'+chave)
            .then(dados=>{if(ativo)setResultado({chave,dados});})
            .catch(e=>{if(ativo)setResultado({chave,erro:e.message});}),250);
        return ()=>{ativo=false;clearTimeout(timer);};
    },[chave]);
    const atual=resultado?.chave===chave ? resultado : null;
    const dados=atual?.dados;
    const mover=p=>setPaginacao({filtro,pagina:p});
    return h(React.Fragment,null,
        h('div',{className:'row',style:{gap:12,flexWrap:'wrap'}},
            h('button',{type:'button',className:'btn btn-s btn-sm',onClick:onVoltar},'← Voltar às despesas'),
            h('h2',null,'Despesas de '+nomePlacaDespesa(linha.placa)+' · '+competenciaDespesa(linha.mes))),
        h('div',{className:'card ind-filtros'},
            h('label',null,'Buscar despesas',h('input',{type:'search',value:busca,maxLength:120,
                onChange:e=>setBusca(e.target.value),placeholder:'Documento, despesa, conta, item, placa, fornecedor ou motorista'}))),
        !atual && h('p',{role:'status'},'Carregando lançamentos…'),
        atual?.erro && h('p',{role:'alert',className:'erro-box'},atual.erro),
        dados && h('div',{className:'card'},
            h('p',null,dados.totais.quantidade+' lançamentos · '+moedaDespesa(dados.totais.valor)),
            dados.lancamentos.length
                ? tabelaIndicadorDespesas([
                    cabecalhoOrdenacaoData('Data',ordemData,()=>setOrdemData(v=>v==='asc'?'desc':'asc')),
                    'Despesa','Conta contábil','Código item','Descrição item','Volume / qtd.','Centro de custo','Fornecedor','Documento','Motorista vinculado','Valor'
                ],dados.lancamentos.map(l=>[l.id,l.data.split('-').reverse().join('/'),l.despesa,
                    [l.conta,l.descricaoConta].filter(Boolean).join(' · '),l.item||'—',l.descricaoItem||'—',
                    l.movimento ? litrosIndicadorKm(l.volume) : (l.volume||'—'),l.centro||'—',
                    l.fornecedor||'—',l.movimento ? [l.documento,l.dataNota&&('Nota em '+dataIndicadorKm(l.dataNota))].filter(Boolean).join(' · ')||'—' :
                        (l.documento||'—'),l.motorista,moedaDespesa(l.valor)]))
                : h('p',null,'Nenhum lançamento encontrado.'),
            h('div',{className:'row',style:{gap:10,marginTop:12}},
                h('button',{type:'button',className:'btn btn-s btn-sm',disabled:pagina<=1,onClick:()=>mover(pagina-1)},'Anterior'),
                h('span',null,'Página '+pagina+' de '+Math.max(1,Math.ceil(dados.totais.quantidade/dados.tamanho))),
                h('button',{type:'button',className:'btn btn-s btn-sm',disabled:pagina*dados.tamanho>=dados.totais.quantidade,
                    onClick:()=>mover(pagina+1)},'Próxima'))));
}
