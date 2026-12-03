import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ler = arquivo => readFileSync(new URL('../'+arquivo,import.meta.url),'utf8');
const fonte = ['indicadores','indicadores-km','indicadores-resultado'].map(m=>ler('js/modulos/'+m+'.js')).join('\n');
const app = ler('app.js');
const identidadeSessao = app.slice(app.indexOf('function identidadeSessaoToken('),app.indexOf('let _token'));
const apiLeituras = app.slice(app.indexOf('const ApiService = {'),app.indexOf('    async _reqRede('));
const token = (nonce,exp) => Buffer.from(JSON.stringify({sub:1,sv:1,nonce,exp})).toString('base64url')+'.assinatura';
const mes = '2026-01';
const veiculos = [
    {placa:'AAA1111',tipo:'Vanderleia',tipoId:1,anoFabricacao:2025,ativo:1},
    {placa:'BBB2222',tipo:'Bitruck',tipoId:2,anoFabricacao:2020,ativo:0}
];
const motoristasFaturamento = [
    {id:'1',nome:'Primeiro motorista',cargas:1,faturamento:100,peso:30,inicio:'2026-01-01',fim:'2026-01-01'},
    {id:'sem',nome:'Sem motorista identificado',cargas:2,faturamento:200,peso:60,inicio:'2026-01-02',fim:'2026-01-03'}
];
const faturamento = {linhas:veiculos.map((v,i)=>({...v,mes,cargas:3,faturamento:i?400:300,peso:90,meta:i?300:500,
    motoristas:i?[{id:'2',nome:'Segundo motorista',faturamento:400,peso:90,cargas:3}]:motoristasFaturamento}))};
const despesas = {
    metas:[{tipoId:1,total:11000,categorias:{Peças:5000}},{tipoId:2,total:13000,categorias:{}}],
    linhas:[
    {...veiculos[0],mes,despesa:'Diesel',motoristaId:'1',motorista:'Primeiro motorista',quantidade:1,conta:null,valor:80},
    {...veiculos[0],mes,despesa:'Peças',motoristaId:'1',motorista:'Primeiro motorista',quantidade:1,conta:null,valor:40},
    {...veiculos[1],mes,despesa:'Diesel',motoristaId:'2',motorista:'Segundo motorista',quantidade:1,conta:null,valor:120},
    {placa:'',mes,despesa:'Diesel',motoristaId:'sem',motorista:'Sem motorista identificado',quantidade:1,conta:null,valor:30}
]};
const km = {veiculos,linhas:veiculos.map((v,i)=>({...v,mes,km:1000*(i+1),litros:i?800:500,
    despesa:i?120:80,diesel:i?600:400,biodiesel:100,
    metaCustoCentavos:i?7:9,metaConsumoMilesimos:i?2400:2200,
    motoristas:[{id:String(i+1),nome:i?'Segundo motorista':'Primeiro motorista'}]}))};

function tela({consultar=false} = {}) {
    const estados = [];
    const efeitos = [];
    const requisicoes = [];
    let ativo = estados;
    let cursor = 0;
    let cursorEfeito = 0;
    const React = {
        Fragment:'fragment',
        createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
        useState(initial) {
            const slot=ativo, i=cursor++;
            if (!(i in slot)) slot[i]=initial;
            return [slot[i],v=>{slot[i]=typeof v==='function'?v(slot[i]):v;}];
        },
        useEffect(fn,deps) {
            if (!consultar || ativo!==estados) return;
            const i=cursorEfeito++, anterior=efeitos[i];
            if (anterior?.deps.every((v,n)=>Object.is(v,deps[n]))) return;
            anterior?.limpar?.();
            efeitos[i]={deps,limpar:fn()};
        },
        useRef:current=>({current}), useMemo:fn=>fn()
    };
    const ctx = vm.createContext({React,HOJE:'2026-01-01',URLSearchParams,Intl,structuredClone,Event,
        useAtualizacaoPortal(){},normalizarPerfil:v=>v,window:{addEventListener(){},dispatchEvent(){}},
        _token:token('sessao',100),_expiraSessao:'2099-01-01',atob,
        lerRede:async (metodo,rota)=>{
            requisicoes.push({metodo,rota});
            if (rota.startsWith('/cargas/me?')) return faturamento;
            if (rota.startsWith('/admin/despesas/indicador?')) return despesas;
            return km;
        }
    });
    vm.runInContext(ler('js/core/cache-leituras.js')+'\n'+identidadeSessao+apiLeituras+'_reqRede:lerRede };\n'+fonte,ctx);
    const render = () => {
        cursor=0; cursorEfeito=0; ativo=estados;
        return vm.runInContext('IndicadoresFrotaPesada()',ctx);
    };
    render();
    if (!consultar) {
        const chave = mes+'/'+mes+'/0';
        estados[6]={faturamento:{chave,dados:faturamento},despesas:{chave,dados:despesas},km:{chave,dados:km}};
    }
    const abrir = aba => {
        nodes(render()).find(n=>n.type==='button'&&texto(n)===aba).props.onClick();
        return render();
    };
    const painel = (root,componente) => {
        const n = nodes(root).find(n=>n.type.name===componente);
        ativo=[]; cursor=0;
        return n.type(n.props);
    };
    const invalidar = modulo => vm.runInContext('invalidarLeiturasPortal('+JSON.stringify([modulo])+')',ctx);
    const atualizarToken = novo => { ctx._token=novo; };
    return {render,abrir,painel,requisicoes,invalidar,atualizarToken};
}
function nodes(n) {
    return n&&typeof n==='object' ? [n,...n.children.flatMap(nodes)] : [];
}
function texto(n) {
    if(n==null)return '';
    return typeof n==='object'?n.children.map(texto).join(' '):String(n);
}
function barra(root) {
    const arvore=nodes(root);
    const n=arvore.find(n=>n.type.name==='BarraFiltrosIndicadores') ||
        arvore.find(n=>n.props.barraFiltros)?.props.barraFiltros;
    return n.type(n.props);
}
function filtro(root,nome) {
    return nodes(barra(root)).find(n=>n.type.name==='FiltroMultiploIndicadores'&&n.props.nome===nome);
}
function botaoPlaca(root,rotulo,classe){
    return nodes(root).find(n=>n.type==='button'&&n.props.className===classe&&n.props['aria-label']===rotulo);
}
function meses(root) {
    return nodes(barra(root)).filter(n=>n.type==='input'&&n.props.type==='month');
}

test('filtro de motorista recorta faturamento e mantém vínculo no detalhamento',()=>{
    const {render}=tela();
    filtro(render(),'Motorista').props.mudar(['sem']);
    let root=render();
    assert.match(texto(root),/200,00/);
    assert.match(texto(root),/60 t/);
    assert.match(texto(root),/500,00/);
    assert.match(texto(root),/0 \/ 1/);
    const detalhe=nodes(root).find(n=>n.type==='button'&&texto(n)==='Detalhar');
    detalhe.props.onClick(); root=render();
    const component=nodes(root).find(n=>n.type.name==='DetalheIndicadoresFrota');
    assert.deepEqual([...component.props.motorista],['sem']);
    assert.equal(component.props.linha.placa,'AAA1111');
    assert.equal(component.props.linha.mes,mes);
    component.props.onVoltar();
    assert.deepEqual([...filtro(render(),'Motorista').props.selecionados],['sem']);
});

test('placa clicada no faturamento acompanha as abas e pode ser desmarcada no KM',()=>{
    const {render,abrir,painel}=tela();
    botaoPlaca(render(),'Filtrar por placa AAA1111','ind-grafico-linha').props.onClick();
    for (const [aba,componente] of [['Despesas','IndicadorDespesas'],['Km e consumo','IndicadorKmConsumo'],['Resultado','IndicadorResultadoFrota']]){
        const conteudo=painel(abrir(aba),componente);
        assert.deepEqual([...filtro(conteudo,'Placa').props.selecionados],['AAA1111']);
        assert.doesNotMatch(texto(conteudo),/BBB2222/);
    }
    const conteudo=painel(abrir('Km e consumo'),'IndicadorKmConsumo');
    botaoPlaca(conteudo,'Remover filtro de placa AAA1111','ind-placa-botao').props.onClick();
    const painelDespesas=painel(abrir('Despesas'),'IndicadorDespesas');
    assert.deepEqual([...filtro(painelDespesas,'Placa').props.selecionados],[]);
    assert.match(texto(painelDespesas),/BBB2222/);
});

test('mesmos filtros em todas as abas e categoria só aplicada em Despesas',()=>{
    const {render,abrir,painel}=tela();
    const selecionados=[['Motorista',['1']],['Tipo de veículo',['1']],['Ano de fabricação',['2025']],['Situação do veículo',['ativo']]];
    for (const [nome,valor] of selecionados) filtro(render(),nome).props.mudar(valor);
    let root=abrir('Despesas');
    filtro(root,'Categoria de despesa').props.mudar(['Peças']);
    root=render();
    assert.match(texto(painel(root,'IndicadorDespesas')),/40,00/);
    const resultado=abrir('Resultado');
    assert.equal(filtro(resultado,'Categoria de despesa'),undefined);
    assert.match(texto(painel(resultado,'IndicadorResultadoFrota')),/120,00/);
    const painelKm=painel(abrir('Km e consumo'),'IndicadorKmConsumo');
    assert.match(texto(painelKm),/1.000 km/);
    assert.doesNotMatch(texto(painelKm),/2.000 km/);
    meses(painelKm)[1].props.onChange({target:{value:'2026-12'}});
    for (const aba of ['Faturamento','Despesas','Km e consumo','Resultado']) {
        const atual=abrir(aba);
        assert.deepEqual(meses(atual).map(n=>n.props.value),[mes,'2026-12']);
        for (const [nome,valor] of selecionados) assert.deepEqual([...filtro(atual,nome).props.selecionados],valor);
    }
    assert.deepEqual([...filtro(abrir('Despesas'),'Categoria de despesa').props.selecionados],['Peças']);
});

test('reaproveita leituras do mesmo período, inclusive em Resultado, e atualiza quando solicitado',async()=>{
    const {render,abrir,requisicoes}=tela({consultar:true});
    const concluir=()=>new Promise(resolve=>setImmediate(resolve));
    await concluir();
    meses(render())[1].props.onChange({target:{value:'2026-12'}});
    render(); await concluir();
    abrir('Despesas'); await concluir();
    abrir('Km e consumo'); await concluir();
    abrir('Resultado'); await concluir();
    filtro(render(),'Motorista').props.mudar(['1']);
    abrir('Faturamento'); await concluir();
    assert.equal(requisicoes.length,4);
    assert.equal(requisicoes.filter(r=>r.rota.includes('ateCompetencia=2026-12')).length,3);
    nodes(barra(render())).find(n=>n.type==='button'&&texto(n)==='Atualizar dados').props.onClick();
    render(); await concluir();
    assert.equal(requisicoes.length,5);
});

test('renovação da sessão preserva as leituras e checklist invalida somente KM',async()=>{
    const {abrir,requisicoes,invalidar,atualizarToken}=tela({consultar:true});
    const concluir=()=>new Promise(resolve=>setImmediate(resolve));
    await concluir();
    abrir('Despesas'); await concluir();
    abrir('Km e consumo'); await concluir();
    assert.equal(requisicoes.length,3);
    atualizarToken(token('sessao',200));
    invalidar('checklists');
    abrir('Resultado'); await concluir();
    assert.equal(requisicoes.length,3);
    abrir('Km e consumo'); await concluir();
    assert.equal(requisicoes.length,4);
    assert.match(requisicoes.at(-1).rota,/\/admin\/indicadores\/km/);
    atualizarToken(token('nova-sessao',300));
    abrir('Faturamento'); await concluir();
    assert.equal(requisicoes.length,5);
});


test('situação das metas é compartilhada e usa o critério de cada painel',()=>{
    const {render,abrir,painel}=tela();
    filtro(render(),'Situação das metas').props.mudar(['dentro']);
    assert.doesNotMatch(texto(render()),/AAA1111/);
    for(const [aba,componente] of [['Despesas','IndicadorDespesas'],['Resultado','IndicadorResultadoFrota'],
        ['Km e consumo','IndicadorKmConsumo']]){
        const conteudo=painel(abrir(aba),componente);
        assert.deepEqual([...filtro(conteudo,'Situação das metas').props.selecionados],['dentro']);
        assert.match(texto(conteudo),/BBB2222/);
        assert.doesNotMatch(texto(conteudo),/AAA1111/);
    }
    filtro(abrir('Despesas'),'Categoria de despesa').props.mudar(['Peças']);
    const custos=painel(render(),'IndicadorDespesas');
    assert.match(texto(custos),/AAA1111/);
    assert.match(texto(custos),/40,00/);
    assert.doesNotMatch(texto(custos),/BBB2222/);
    const resultado=painel(abrir('Resultado'),'IndicadorResultadoFrota');
    assert.match(texto(resultado),/BBB2222/);
    assert.doesNotMatch(texto(resultado),/AAA1111/);
});

test('painel de KM exibe métricas ponderadas e cinco gráficos que respeitam a seleção da placa',()=>{
    const {abrir,painel,render}=tela();
    const conteudo=painel(abrir('Km e consumo'),'IndicadorKmConsumo');
    assert.match(texto(conteudo),/Custo por km.*0,07\/km/);
    assert.match(texto(conteudo),/Consumo médio.*2,308 km\/L/);
    assert.match(texto(conteudo),/Total de KM rodados.*3.000 km/);
    assert.match(texto(conteudo),/Volume de diesel abastecido.*1.000 L/);
    const graficos=nodes(conteudo).find(n=>n.type.name==='PainelGraficosKm');
    const painelGraficos=graficos.type(graficos.props);
    const recolhiveis=nodes(painelGraficos).filter(n=>n.type==='details');
    assert.equal(recolhiveis.length,5);
    assert.ok(recolhiveis.every(n=>!n.props.open && n.children[0].type==='summary'));
    const conferencia=nodes(conteudo).find(n=>n.type==='details'&&texto(n.children[0]).startsWith('Conferir por placa e mês'));
    assert.ok(conferencia && !conferencia.props.open);
    const custo=nodes(painelGraficos).find(n=>n.props['aria-label']==='Custo por km por veículo');
    botaoPlaca(custo,'Filtrar por placa AAA1111','ind-grafico-linha').props.onClick();
    const filtrado=painel(render(),'IndicadorKmConsumo');
    assert.match(texto(filtrado),/Consumo médio.*2 km\/L/);
    assert.doesNotMatch(texto(filtrado),/BBB2222/);
});

test('KM usa as suas próprias metas sem novas consultas ao alternar a situação',async()=>{
    const {render,abrir,requisicoes}=tela({consultar:true});
    const concluir=()=>new Promise(resolve=>setImmediate(resolve));
    await concluir();
    abrir('Km e consumo'); await concluir();
    assert.equal(requisicoes.length,2);
    filtro(render(),'Situação das metas').props.mudar(['fora']);
    render(); await concluir();
    assert.equal(requisicoes.length,2);
    assert.equal(requisicoes.filter(r=>r.rota.startsWith('/admin/despesas/indicador')).length,0);
    filtro(render(),'Situação das metas').props.mudar(['dentro']);
    render(); await concluir();
    assert.equal(requisicoes.length,2);
});


test('metas de KM colorem custo e consumo de forma independente com legenda comum',()=>{
    const {abrir,painel}=tela();
    const kmPainel=painel(abrir('Km e consumo'),'IndicadorKmConsumo');
    const graficos=nodes(kmPainel).find(n=>n.type.name==='PainelGraficosKm');
    const renderizar=linhas=>graficos.type({...graficos.props,linhas});
    const medir=(graficosRenderizados,titulo)=>{
        const bloco=nodes(graficosRenderizados).find(n=>n.props['aria-label']===titulo);
        const ponto=botaoPlaca(bloco,'Filtrar por placa AAA1111','ind-grafico-linha');
        return {cor:nodes(ponto).find(n=>n.props.className==='ind-barra').children[0].props.style.background,
            titulo:ponto.props.title};
    };
    const comMetas=renderizar(graficos.props.linhas);
    assert.equal(medir(comMetas,'Custo por km por veículo').cor,'#218454');
    assert.match(medir(comMetas,'Custo por km por veículo').titulo,/Dentro da meta/);
    assert.equal(medir(comMetas,'Consumo médio por veículo').cor,'#bd4237');
    assert.match(medir(comMetas,'Consumo médio por veículo').titulo,/Fora da meta/);
    const semMetas=renderizar(graficos.props.linhas.map(l=>({...l,metaCustoCentavos:null,metaConsumoMilesimos:null})));
    assert.equal(medir(semMetas,'Custo por km por veículo').cor,'#65747b');
    assert.equal(medir(semMetas,'Consumo médio por veículo').cor,'#65747b');
    const legenda=nodes(semMetas).find(n=>n.props.className==='ind-legenda');
    assert.match(texto(legenda),/Dentro da meta.*Fora da meta.*Sem meta aplicável/);
});
