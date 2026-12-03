function cruzarResultadoFrota(receitas, despesas) {
    const grupos = new Map();
    function grupo(linha) {
        const id = chavePlacaMesIndicadores(linha);
        if (!grupos.has(id)) grupos.set(id, {
            id, placa: linha.placa, mes: linha.mes, tipo: '', tipoId: null, anoFabricacao: null, ativo: null, receita: null, despesas: []
        });
        return grupos.get(id);
    }
    for (const linha of despesas) {
        // Centros sem cadastro e custos gerais fazem parte do consolidado, como na planilha.
        if (linha.frota === 'FROTA_LEVE') continue;
        const g = grupo(linha);
        g.tipo ||= linha.tipo;
        g.tipoId ??= linha.tipoId;
        g.anoFabricacao ??= linha.anoFabricacao;
        g.ativo ??= linha.ativo;
        g.despesas.push(linha);
    }
    for (const linha of receitas) {
        const g = grupo(linha);
        g.tipo ||= linha.tipo;
        g.tipoId ??= linha.tipoId;
        g.anoFabricacao ??= linha.anoFabricacao;
        g.ativo ??= linha.ativo;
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

function IndicadorResultadoFrota({inicio,fim,filtros,filtroPlaca,barraFiltros,periodoValido:valido,
    receita,despesas,revisao}) {
    const h = React.createElement;
    const [ordem,setOrdem] = React.useState('desc');
    const [detalhe,setDetalhe] = React.useState(null);
    const motoristas = filtros.motorista;
    const erro = receita?.erro || despesas?.erro;
    const carregado = Boolean(receita?.dados && despesas?.dados);
    const base = React.useMemo(()=>carregado ? cruzarResultadoFrota(receita.dados.linhas,despesas.dados.linhas) : [],
        [receita,despesas,carregado]);
    const moeda = moedaDespesa;
    const percentual = new Intl.NumberFormat('pt-BR',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:2}).format;
    const formatarMargem = valor => valor===null?'—':percentual(valor);
    const metas = new Map((despesas?.dados?.metas || []).map(m=>[m.tipoId,m]));
    const estados = [['positivo','Positivo'],['negativo','Negativo'],['zerado','Zerado']];
    const estado = valor => Math.round(valor*100)>0?'positivo':Math.round(valor*100)<0?'negativo':'zerado';
    const cor = valor => ({positivo:'#218454',negativo:'#bd4237',zerado:'#65747b'})[estado(valor)];
    const rotuloEstado = valor => estados.find(([id])=>id===estado(valor))[1];
    const linhas = base.filter(l=>veiculoNosFiltrosIndicadores(l,filtros))
        .flatMap(l=>{
            const receita = faturamentoDosMotoristas(l.receita,motoristas);
            const despesas = motoristas.length ? l.despesas.filter(d=>motoristas.includes(d.motoristaId)) : l.despesas;
            if (!receita && !despesas.length) return [];
            if (filtros.situacaoMetas.length &&
                !filtros.situacaoMetas.includes(situacaoMetasFinanceiras(receita,despesas,metas,motoristas))) return [];
            const faturamento = receita?.faturamento ?? 0;
            const despesa = despesas.reduce((s,d)=>s+d.valor,0);
            const resultado = faturamento-despesa;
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
    const viagens = linhas.some(l=>l.receita);
    const custos = linhas.some(l=>l.despesas.length);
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
                    ...(porVeiculo?acaoFiltroPlaca(filtroPlaca,placaIndicador({placa:l.id}),nome(l.id)):{})},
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
        barraFiltros,
        carregado && filtros.situacaoMetas.length>0 && h('p',{className:'muted'},
            'Situação das metas por placa e mês. Uma meta de faturamento ou de despesas fora do limite classifica o mês como fora da meta.'),
        !valido && h('p',{role:'alert',className:'aviso-box'},'Selecione um intervalo válido de até 12 competências.'),
        valido && !carregado && !erro && h('p',{role:'status'},'Carregando resultado…'),
        erro && h('p',{role:'alert',className:'erro-box'},erro),
        carregado && (!linhas.length ? h('p',{className:'aviso-box'},'Nenhum lançamento nos filtros selecionados.') :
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
                        l.id,competenciaDespesa(l.mes),botaoPlacaIndicadores(filtroPlaca,placaIndicador(l),nomePlacaDespesa(l.placa)),l.tipo||'—',l.nomes||'—',
                        moeda(l.faturamento),moeda(l.despesa),
                        h('strong',{style:{color:cor(l.resultado)}},moeda(l.resultado)),formatarMargem(l.margem),rotuloEstado(l.resultado),
                        h('div',{className:'row',style:{gap:6,flexWrap:'wrap'}},
                            l.receita && h('button',{type:'button',className:'btn btn-s btn-sm',
                                onClick:()=>setDetalhe({modo:'receita',linha:l})},'Cargas'),
                            l.despesas.length>0 && h('button',{type:'button',className:'btn btn-s btn-sm',
                                onClick:()=>setDetalhe({modo:'despesa',linha:l})},'Despesas'))
                    ]))))));
}
