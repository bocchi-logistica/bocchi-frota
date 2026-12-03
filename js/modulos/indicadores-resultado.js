function cruzarResultadoFrota(receitas, despesas) {
    const grupos = new Map();
    function grupo(linha) {
        const id = linha.placa + '/' + linha.mes;
        if (!grupos.has(id)) grupos.set(id, {
            id, placa: linha.placa, mes: linha.mes, tipo: '', anoFabricacao: null, receita: null, despesas: []
        });
        return grupos.get(id);
    }
    for (const linha of despesas) {
        // Centros sem cadastro e custos gerais fazem parte do consolidado, como na planilha.
        if (linha.frota === 'FROTA_LEVE') continue;
        const g = grupo(linha);
        g.tipo ||= linha.tipo;
        g.anoFabricacao ??= linha.anoFabricacao;
        g.despesas.push(linha);
    }
    for (const linha of receitas) {
        const g = grupo(linha);
        g.tipo ||= linha.tipo;
        g.anoFabricacao ??= linha.anoFabricacao;
        g.receita = linha;
    }
    return [...grupos.values()];
}

function resumirResultadoFrota(linhas) {
    const totais = linhas.reduce((s, l) => ({
        faturamento: s.faturamento + l.faturamento,
        despesa: s.despesa + l.despesa,
        peso: s.peso + l.peso
    }), {faturamento:0,despesa:0,peso:0});
    const resultado = totais.faturamento - totais.despesa;
    return {
        ...totais, resultado,
        margem: totais.faturamento > 0 ? resultado/totais.faturamento : null
    };
}

function IndicadorResultadoFrota({ filtroPlaca }) {
    const h = React.createElement;
    const mesAtual = HOJE.slice(0,7);
    const inicioAno = mesAtual.slice(0,4) + '-01';
    const [inicio,setInicio] = React.useState(inicioAno);
    const [fim,setFim] = React.useState(mesAtual);
    const {placas,mudar:setPlacas} = filtroPlaca;
    const [motoristas,setMotoristas] = React.useState([]);
    const [anos,setAnos] = React.useState([]);
    const [tipos,setTipos] = React.useState([]);
    const [situacoes,setSituacoes] = React.useState([]);
    const [ordem,setOrdem] = React.useState('desc');
    const [revisao,setRevisao] = React.useState(0);
    const [consulta,setConsulta] = React.useState(null);
    const [detalhe,setDetalhe] = React.useState(null);
    const indice = mes => Number(mes.slice(0,4))*12 + Number(mes.slice(5));
    const valido = Boolean(inicio && fim && inicio<=fim && indice(fim)-indice(inicio)<12);
    const chave = [inicio,fim,revisao].join('/');
    React.useEffect(()=>{
        if (!valido) return;
        let ativa = true;
        const periodo = {competencia:inicio,ateCompetencia:fim};
        const filtrosReceita = new URLSearchParams({...periodo,modo:'indicadores'});
        const filtrosDespesa = new URLSearchParams({...periodo,modo:'painel'});
        Promise.all([
            ApiService._req('GET','/cargas/me?'+filtrosReceita),
            ApiService._req('GET','/admin/despesas/indicador?'+filtrosDespesa)
        ]).then(([receitas,despesas])=>{
            if (ativa) setConsulta({chave,base:cruzarResultadoFrota(receitas.linhas,despesas.linhas)});
        }).catch(e=>{if(ativa)setConsulta({chave,erro:e.message});});
        return ()=>{ativa=false;};
    },[chave,valido,inicio,fim]);

    const atual = consulta?.chave === chave ? consulta : null;
    const base = atual?.base || [];
    const moeda = moedaDespesa;
    const percentual = new Intl.NumberFormat('pt-BR',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:2}).format;
    const formatarMargem = valor => valor===null?'—':percentual(valor);
    const anoDe = l=>String(l.anoFabricacao ?? 'sem');
    const tipoDe = l=>l.tipo || 'sem';
    const chavePlaca = placa=>placa || 'sem';
    const inclui = (selecao,valor) => !selecao.length || selecao.includes(valor);
    const selecaoMotoristas = new Set(motoristas);
    const estados = [['positivo','Positivo'],['negativo','Negativo'],['zerado','Zerado']];
    const estado = valor => Math.round(valor*100)>0?'positivo':Math.round(valor*100)<0?'negativo':'zerado';
    const cor = valor => ({positivo:'#218454',negativo:'#bd4237',zerado:'#65747b'})[estado(valor)];
    const rotuloEstado = valor => estados.find(([id])=>id===estado(valor))[1];
    const linhas = base.filter(l=>inclui(placas,chavePlaca(l.placa))&&inclui(anos,anoDe(l))&&inclui(tipos,tipoDe(l)))
        .flatMap(l=>{
            let receita = l.receita;
            let despesas = l.despesas;
            if (selecaoMotoristas.size) {
                const grupo = (receita?.motoristas || []).filter(m=>selecaoMotoristas.has(m.id));
                receita = grupo.length ? {...receita,motoristas:grupo,
                    faturamento:grupo.reduce((s,m)=>s+m.faturamento,0),peso:grupo.reduce((s,m)=>s+m.peso,0)} : null;
                despesas = despesas.filter(d=>selecaoMotoristas.has(d.motoristaId));
            }
            if (!receita && !despesas.length) return [];
            const faturamento = receita?.faturamento ?? 0;
            const despesa = despesas.reduce((s,d)=>s+d.valor,0);
            const resultado = faturamento-despesa;
            if (!inclui(situacoes,estado(resultado))) return [];
            const nomes = new Map([
                ...(receita?.motoristas || []).map(m=>[m.id,m.nome]),
                ...despesas.map(d=>[d.motoristaId,d.motorista])
            ]);
            return [{...l,receita,despesas,faturamento,despesa,resultado,peso:receita?.peso ?? 0,
                margem:faturamento>0?resultado/faturamento:null,nomes:[...nomes.values()].join(' / ')}];
        });
    function agrupar(chaveGrupo) {
        const grupos = new Map();
        for (const linha of linhas) {
            const id = chaveGrupo(linha);
            if (!grupos.has(id)) grupos.set(id,[]);
            grupos.get(id).push(linha);
        }
        return [...grupos].map(([id,itens])=>({id,...resumirResultadoFrota(itens)}));
    }
    const totais = resumirResultadoFrota(linhas);
    const porMes = agrupar(l=>l.mes).sort((a,b)=>a.id.localeCompare(b.id));
    const porPlaca = agrupar(l=>l.placa).sort((a,b)=>b.resultado-a.resultado || a.id.localeCompare(b.id));
    const ordenadas = [...linhas].sort((a,b)=>(ordem==='asc'?1:-1)*a.mes.localeCompare(b.mes) ||
        a.placa.localeCompare(b.placa));
    const opcoes = (pares) => [...new Map(pares)].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'pt-BR'));
    const filtro = (nome,selecionados,mudar,pares) =>
        h(FiltroMultiploIndicadores,{nome,selecionados,mudar,opcoes:pares});
    const avancados = [anos,tipos,situacoes].filter(v=>v.length).length;
    const viagens = linhas.some(l=>l.receita);
    const custos = linhas.some(l=>l.despesas.length);
    function limpar() {
        setInicio(inicioAno);setFim(mesAtual);setPlacas([]);setMotoristas([]);setAnos([]);setTipos([]);setSituacoes([]);
    }
    const kpis = [
        ['Faturamento',moeda(totais.faturamento)],
        ['Despesas',moeda(totais.despesa)],
        ['Resultado',moeda(totais.resultado)],
        ['Margem',formatarMargem(totais.margem)],
        ['Frete por tonelada',totais.peso>0?moeda(totais.faturamento/totais.peso):'—'],
        ['Despesa por tonelada',totais.peso>0?moeda(totais.despesa/totais.peso):'—']
    ];
    function grafico(titulo,itens,nome,medidas,porVeiculo = false) {
        const max = Math.max(1,...itens.flatMap(l=>medidas.map(([campo])=>Math.abs(l[campo]))));
        return h('details',{className:'card ind-grafico'},
            h('summary',null,titulo),
            medidas.length>1 && h('div',{className:'ind-legenda ind-resultado-series'},
                medidas.map(([campo,rotulo,tinta])=>h('span',{key:campo},h('i',{style:{background:tinta}}),rotulo))),
            h('div',{className:'ind-grafico-dados'},itens.map(l=>
                h(porVeiculo?'button':'div',{key:l.id,className:'ind-resultado-linha',
                    ...(porVeiculo?acaoFiltroPlaca(filtroPlaca,chavePlaca(l.id),nome(l.id)):{})},
                    h('strong',null,nome(l.id)),
                    h('span',{className:'ind-resultado-barras'},medidas.map(([campo,rotulo,tinta])=>
                        h('span',{key:campo,className:'ind-resultado-barra',title:rotulo+' · '+moeda(l[campo])},
                            h('span',{className:'ind-barra','aria-hidden':true},
                                h('span',{style:{width:Math.abs(l[campo])/max*100+'%',background:tinta || cor(l[campo])}})),
                            h('span',{className:'num','aria-label':rotulo+' '+moeda(l[campo])},moeda(l[campo])))))))));
    }
    const medidasComparacao = [['faturamento','Faturamento','#267a70'],['despesa','Despesas','#8a622c']];
    const medidasResultado = [['resultado','Resultado']];
    if (detalhe?.modo==='receita') return h(DetalheIndicadoresFrota,{
        linha:{...detalhe.linha.receita,tipo:detalhe.linha.tipo},motorista:motoristas,revisao,onVoltar:()=>setDetalhe(null)
    });
    if (detalhe?.modo==='despesa') return h(DetalheIndicadorDespesas,{
        linha:detalhe.linha,despesa:[],motorista:motoristas,onVoltar:()=>setDetalhe(null)
    });

    return h(React.Fragment,null,
        h('style',null,`
            .ind-resultado-linha{display:grid;grid-template-columns:minmax(95px,1fr) minmax(0,3fr);gap:9px;
                align-items:center;padding:5px 0;font-size:12px}
            .ind-resultado-barra{display:grid;grid-template-columns:minmax(12px,1fr) max-content;gap:8px;align-items:center}
            .ind-resultado-barras{display:grid;gap:5px}
            .ind-resultado-series{margin-top:8px}
            @media(max-width:440px){.ind-resultado-linha{grid-template-columns:1fr;gap:4px}}
        `),
        h('header',{className:'ind-cabecalho'},h('h2',null,'Resultado da frota pesada'),
            valido && h('span',{className:'ind-periodo'},competenciaDespesa(inicio)+' — '+competenciaDespesa(fim))),
        h('div',{className:'card ind-filtros-card'},
            h('div',{className:'ind-filtros-principais'},
                h('label',null,'Competência inicial',h('input',{type:'month',value:inicio,onChange:e=>setInicio(e.target.value)})),
                h('label',null,'Competência final',h('input',{type:'month',value:fim,onChange:e=>setFim(e.target.value)})),
                filtro('Placa',placas,setPlacas,opcoes(base.map(l=>[chavePlaca(l.placa),nomePlacaDespesa(l.placa)]))),
                filtro('Motorista',motoristas,setMotoristas,opcoes(base.flatMap(l=>[
                    ...(l.receita?.motoristas || []).map(m=>[m.id,m.nome]),
                    ...l.despesas.map(d=>[d.motoristaId,d.motorista])
                ])))),
            h('details',{className:'ind-filtros-avancados'},
                h('summary',null,h('span',null,'Mais filtros'),
                    avancados>0 && h('span',{className:'ind-filtros-contagem'},avancados===1?'1 aplicado':avancados+' aplicados'),
                    h('span',{className:'ind-filtros-seta','aria-hidden':true},'⌄')),
                h('div',{className:'ind-filtros-extras'},
                    filtro('Ano de fabricação',anos,setAnos,opcoes(base.map(l=>[anoDe(l),l.anoFabricacao ?? 'Não informado']))),
                    filtro('Tipo de veículo',tipos,setTipos,opcoes(base.map(l=>[tipoDe(l),l.tipo || 'Não informado']))),
                    filtro('Situação',situacoes,setSituacoes,estados))),
            h('div',{className:'ind-acoes'},
                h('button',{type:'button',className:'btn btn-s btn-sm',onClick:limpar},'Limpar filtros'),
                h('button',{type:'button',className:'btn btn-p btn-sm',disabled:!valido || !atual,
                    onClick:()=>{ApiService.limparCache();setRevisao(v=>v+1);}},'Atualizar dados'))),
        !valido && h('p',{role:'alert',className:'aviso-box'},'Selecione um intervalo válido de até 12 competências.'),
        valido && !atual && h('p',{role:'status'},'Carregando resultado…'),
        atual?.erro && h('p',{role:'alert',className:'erro-box'},atual.erro),
        atual?.base && (!linhas.length ? h('p',{className:'aviso-box'},'Nenhum lançamento nos filtros selecionados.') :
            h(React.Fragment,null,
                (!viagens || !custos) && h('p',{className:'aviso-box'},
                    viagens?'Sem despesas importadas neste recorte.':'Sem faturamento registrado neste recorte.'),
                h('div',{className:'ind-kpis'},kpis.map(([nome,valor])=>
                    h('div',{key:nome,className:'card ind-kpi'+(nome==='Resultado'?' ind-destaque':'')},
                        h('small',{className:'ind-kpi-titulo'},nome),
                        h('strong',{className:'ind-valor num',style:nome==='Resultado'?{color:cor(totais.resultado)}:undefined},valor)))),
                h('div',{className:'ind-graficos'},
                    h('div',{className:'ind-coluna-graficos'},
                        grafico('Resultado por placa',porPlaca,nomePlacaDespesa,medidasResultado,true),
                        grafico('Faturamento e despesas por placa',porPlaca,nomePlacaDespesa,medidasComparacao,true)),
                    h('div',{className:'ind-coluna-graficos'},
                        grafico('Resultado por mês',porMes,competenciaDespesa,medidasResultado),
                        grafico('Faturamento e despesas por mês',porMes,competenciaDespesa,medidasComparacao))),
                h('details',{className:'card ind-tabela'},
                    h('summary',null,'Conferir resultado por placa e mês ('+ordenadas.length+')'),
                    tabelaIndicadorDespesas([
                        cabecalhoOrdenacaoData('Mês',ordem,()=>setOrdem(v=>v==='asc'?'desc':'asc')),
                        'Placa','Tipo','Motorista(s)','Faturamento','Despesas','Resultado','Margem','Situação','Detalhes'
                    ],ordenadas.map(l=>[
                        l.id,competenciaDespesa(l.mes),botaoPlacaIndicadores(filtroPlaca,chavePlaca(l.placa),nomePlacaDespesa(l.placa)),l.tipo||'—',l.nomes||'—',
                        moeda(l.faturamento),moeda(l.despesa),
                        h('strong',{style:{color:cor(l.resultado)}},moeda(l.resultado)),formatarMargem(l.margem),rotuloEstado(l.resultado),
                        h('div',{className:'row',style:{gap:6,flexWrap:'wrap'}},
                            l.receita && h('button',{type:'button',className:'btn btn-s btn-sm',
                                onClick:()=>setDetalhe({modo:'receita',linha:l})},'Cargas'),
                            l.despesas.length>0 && h('button',{type:'button',className:'btn btn-s btn-sm',
                                onClick:()=>setDetalhe({modo:'despesa',linha:l})},'Despesas'))
                    ]))))));
}
