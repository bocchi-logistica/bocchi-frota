import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=['indicadores','indicadores-km','indicadores-resultado']
    .map(modulo=>fs.readFileSync(new URL('../js/modulos/'+modulo+'.js',import.meta.url),'utf8')).join('\n');
function tela(){
    const states=[]; let cursor=0; let estadoAtivo=states;
    const React={Fragment:'fragment',createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
        useState(initial){const index=cursor++;const slot=estadoAtivo;if(!(index in slot))slot[index]=initial;return [slot[index],v=>slot[index]=typeof v==='function'?v(slot[index]):v];},useEffect(){},useRef:current=>({current})};
    const ctx=vm.createContext({React,HOJE:'2026-01-01',URLSearchParams,Intl,ApiService:{limparCache(){}},normalizarPerfil:v=>v});
    vm.runInContext(source,ctx);
    const render=()=>{cursor=0;estadoAtivo=states;return vm.runInContext('IndicadoresFrotaPesada()',ctx);};
    render();states[10]={chave:'2026-01/2026-01/0',linhas:[{mes:'2026-01',placa:'AAA1111',tipo:'Vanderleia',anoFabricacao:2025,cargas:3,faturamento:300,peso:90,meta:500,
        motoristas:[{id:'1',nome:'Primeiro motorista',cargas:1,faturamento:100,peso:30,inicio:'2026-01-01',fim:'2026-01-01'},
            {id:'sem',nome:'Sem motorista identificado',cargas:2,faturamento:200,peso:60,inicio:'2026-01-02',fim:'2026-01-03'}]}]};
    const chave='2026-01/2026-01/0';
    const veiculos=[{placa:'AAA1111',tipo:'Vanderleia'},{placa:'BBB2222',tipo:'Bitruck'}];
    const despesas=veiculos.concat({placa:'',tipo:''}).map((v,i)=>({...v,
        mes:'2026-01',despesa:'Diesel',motoristaId:'1',motorista:'Motorista',quantidade:1,
        anoFabricacao:2025,conta:null,valor:80*(i+1)
    }));
    const consultas={
        IndicadorDespesas:[9,{chave,dados:{linhas:despesas}}],
        IndicadorKmConsumo:[4,{chave,dados:{veiculos,linhas:veiculos.map((v,i)=>({...v,mes:'2026-01',km:1000*(i+1)}))}}],
        IndicadorResultadoFrota:[8,{chave,base:despesas.map(v=>({...v,id:v.placa+'/'+v.mes,despesas:[v],receita:null}))}]
    };
    const renderPainel=(aba,componente)=>{
        const root=render();
        nodes(root).find(n=>n.type==='button'&&texto(n)===aba).props.onClick();
        const painel=nodes(render()).find(n=>n.type.name===componente);
        const [indice,dados]=consultas[componente];
        estadoAtivo=[];
        estadoAtivo[indice]=dados;
        cursor=0;
        return painel.type(painel.props);
    };
    return {render,states,renderPainel};
}
function nodes(n){if(!n||typeof n!=='object')return [];return [n,...n.children.flatMap(nodes)];}
function texto(n){if(n==null)return '';return typeof n==='object'?n.children.map(texto).join(' '):String(n);}

test('filtro de motorista recorta totais e botão detalhar preserva placa/mês e motorista selecionado',()=>{
    const {render}=tela();let root=render();
    const filtro=nodes(root).find(n=>n.type.name==='FiltroMultiploIndicadores'&&n.props.nome==='Motorista');
    const opcao=nodes(filtro.type(filtro.props)).find(n=>n.type==='label'&&texto(n).includes('Sem motorista identificado'));
    opcao.children.find(n=>n.type==='input').props.onChange({target:{checked:true}});root=render();
    assert.match(texto(root),/200,00/);assert.match(texto(root),/60 t/);
    assert.match(texto(root),/500,00/);assert.match(texto(root),/0 \/ 1/);
    assert.match(texto(root),/Fora da meta/);
    const detalhe=nodes(root).find(n=>n.type==='button'&&texto(n)==='Detalhar');
    detalhe.props.onClick();root=render();
    const component=nodes(root).find(n=>typeof n.type==='function'&&n.type.name==='DetalheIndicadoresFrota');
    assert.deepEqual([...component.props.motorista],['sem']);assert.equal(component.props.linha.placa,'AAA1111');assert.equal(component.props.linha.mes,'2026-01');
    component.props.onVoltar();root=render();
    const filtroAoVoltar=nodes(root).find(n=>n.type.name==='FiltroMultiploIndicadores'&&n.props.nome==='Motorista');
    assert.deepEqual([...filtroAoVoltar.props.selecionados],['sem']);
    assert.equal(nodes(root).find(n=>n.type==='input'&&n.props.type==='month').props.value,'2026-01');
});

test('Despesas abre a tela própria e apresenta carregamento sem valores fictícios',()=>{
    const {render}=tela();let root=render();
    nodes(root).find(n=>n.type==='button'&&texto(n)==='Despesas').props.onClick();root=render();
    const despesas=nodes(root).find(n=>n.type.name==='IndicadorDespesas');
    const painel=despesas.type(despesas.props);
    assert.match(texto(painel),/Carregando despesas/);
    assert.doesNotMatch(texto(painel),/R\$/);
    nodes(root).find(n=>n.type==='button'&&texto(n)==='Faturamento').props.onClick();root=render();
    assert.match(texto(root),/Conferir valores por placa/);
});

function botao(root,rotulo,classe){
    return nodes(root).find(n=>n.type==='button'&&n.props.className===classe&&n.props['aria-label']===rotulo);
}
function filtroPlaca(root){
    return nodes(root).find(n=>n.type.name==='FiltroMultiploIndicadores'&&n.props.nome==='Placa');
}

test('placa clicada no faturamento acompanha as abas e pode ser desmarcada no KM',()=>{
    const {render,renderPainel}=tela();
    botao(render(),'Filtrar por placa AAA1111','ind-grafico-linha').props.onClick();
    for (const [aba,componente] of [['Despesas','IndicadorDespesas'],['Km e consumo','IndicadorKmConsumo'],['Resultado','IndicadorResultadoFrota']]){
        const painel=renderPainel(aba,componente);
        assert.deepEqual([...filtroPlaca(painel).props.selecionados],['AAA1111']);
        assert.doesNotMatch(texto(painel),/BBB2222/);
    }
    const km=renderPainel('Km e consumo','IndicadorKmConsumo');
    botao(km,'Remover filtro de placa AAA1111','ind-placa-botao').props.onClick();
    const despesas=renderPainel('Despesas','IndicadorDespesas');
    assert.deepEqual([...filtroPlaca(despesas).props.selecionados],[]);
    assert.match(texto(despesas),/BBB2222/);
});

test('gráficos de Despesas e Resultado alternam o filtro de placa e custos gerais ficam no painel de origem',()=>{
    const {renderPainel}=tela();
    let despesas=renderPainel('Despesas','IndicadorDespesas');
    botao(despesas,'Filtrar por placa BBB2222','ind-despesa-barra-linha').props.onClick();
    const resultado=renderPainel('Resultado','IndicadorResultadoFrota');
    assert.deepEqual([...filtroPlaca(resultado).props.selecionados],['BBB2222']);
    botao(resultado,'Remover filtro de placa BBB2222','ind-resultado-linha').props.onClick();
    despesas=renderPainel('Despesas','IndicadorDespesas');
    botao(despesas,'Filtrar por placa Geral / sem placa','ind-placa-botao').props.onClick();
    assert.deepEqual([...filtroPlaca(renderPainel('Despesas','IndicadorDespesas')).props.selecionados],['sem']);
    const km=renderPainel('Km e consumo','IndicadorKmConsumo');
    assert.deepEqual([...filtroPlaca(km).props.selecionados],[]);
    assert.match(texto(km),/AAA1111/);
});
