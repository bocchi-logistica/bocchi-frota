import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../js/modulos/importacao.js',import.meta.url),'utf8');
const colunas = ['NEGOCIO','EMPRESA','DATA','CODIGO ITEM','DESCRICAO ITEM','CLIFOR','NOME CLIFOR',
    'CENTRO CUSTO','DESCRICAO CENTRO CUSTO','CONTA CONTABIL','DESCRICAO CONTA CONTABIL','ORIGEM','LOTE',
    'N° DOCUMENTO','QT DOC','VALOR'];
const lancamento = (data,centro,descricao,valor) =>
    [1,1,data,10,'DIESEL',1,'Fornecedor',centro,descricao,'101','Combustível','NF','2026','20',1,valor];
const planilha = [colunas,
    lancamento('01/09/2026',302,'VEICULO PLACA IZD 7A08',100),
    lancamento('01/09/2026',320,'veiculo placa TQO-0H10',200),
    lancamento('01/09/2026',200,'VEICULOS PESADOS',300),
    lancamento('01/10/2026',302,'VEICULO PLACA IZD 7A08',400)];

function iniciarTela(responder) {
    const estados = [];
    const enviados = [];
    let cursor = 0;
    const React = {
        Fragment:'fragment',
        createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)})
    };
    const useState = inicial => {
        const i = cursor++;
        if (!(i in estados)) estados[i] = inicial;
        return [estados[i],v=>{estados[i] = typeof v === 'function' ? v(estados[i]) : v;}];
    };
    const XLSX = {read:linhas=>({SheetNames:['CUSTOS'],Sheets:{CUSTOS:linhas}}),utils:{sheet_to_json:v=>v}};
    const ApiService = {_req:async (metodo,rota,dados)=>{
        enviados.push({metodo,rota,dados});
        return responder ? responder(metodo,rota,dados) : {novas:dados.linhas.length,repetidas:0};
    }};
    const ctx = vm.createContext({React,useState,XLSX,ApiService,Modal(){}});
    vm.runInContext(fonte,ctx);
    const render = () => {
        cursor = 0;
        return vm.runInContext('AdmImportarDespesas()',ctx);
    };
    const carregar = async linhas => {
        const entrada = nos(render()).find(n=>n.type==='input'&&n.props.type==='file');
        entrada.props.onChange({target:{files:[{name:'custos.xlsx',arrayBuffer:async()=>linhas}]}});
        await new Promise(resolve=>setImmediate(resolve));
    };
    return { render, carregar, enviados };
}
function nos(n) {
    return n && typeof n==='object' ? [n,...n.children.flatMap(nos)] : [];
}
function texto(n) {
    return n && typeof n==='object' ? n.children.map(texto).join(' ') : n ?? '';
}
function campo(tela,rotulo) {
    const label = nos(tela).find(n=>n.type==='label'&&texto(n).trim()===rotulo);
    return label.children.find(n=>n.type==='input');
}
function botao(tela,rotulo) {
    return nos(tela).find(n=>n.type==='button'&&texto(n)===rotulo);
}

test('importação envia apenas lançamentos dos meses e placas selecionados', async()=>{
    const {render,carregar,enviados}=iniciarTela();
    await carregar(planilha);
    assert.equal(campo(render(),'IZD7A08').props.checked,true);
    assert.equal(campo(render(),'TQO0H10').props.checked,true);
    campo(render(),'09/2026').props.onChange();
    campo(render(),'TQO0H10').props.onChange({target:{checked:false}});
    assert.match(texto(render()),/2 lançamentos selecionados/);
    await botao(render(),'Confirmar importação').props.onClick();
    assert.equal(enviados[0].metodo,'POST');
    assert.equal(enviados[0].rota,'/admin/despesas/importar');
    assert.deepEqual(Array.from(enviados[0].dados.linhas,l=>l.valor),[100,300]);

    campo(render(),'Incluir despesas sem placa').props.onChange({target:{checked:false}});
    await botao(render(),'Confirmar importação').props.onClick();
    assert.deepEqual(Array.from(enviados[1].dados.linhas,l=>l.valor),[100]);
});

test('controles em lote e novo arquivo restauram a seleção de placas', async()=>{
    const {render,carregar,enviados}=iniciarTela();
    await carregar(planilha);
    campo(render(),'09/2026').props.onChange();
    campo(render(),'Incluir despesas sem placa').props.onChange({target:{checked:false}});
    botao(render(),'Desmarcar todas').props.onClick();
    assert.equal(botao(render(),'Confirmar importação').props.disabled,true);
    await botao(render(),'Confirmar importação').props.onClick();
    assert.equal(enviados.length,0);
    botao(render(),'Selecionar todas').props.onClick();
    await botao(render(),'Confirmar importação').props.onClick();
    assert.deepEqual(Array.from(enviados[0].dados.linhas,l=>l.valor),[100,200]);
    botao(render(),'Desmarcar todas').props.onClick();
    await carregar(planilha);
    assert.equal(campo(render(),'TQO0H10').props.checked,true);
    assert.equal(campo(render(),'Incluir despesas sem placa').props.checked,true);
});


test('sincronização só aplica após exibir a prévia de meses, placas e retiradas', async()=>{
    const resumo={entradas:1,valorEntradas:100,alteracoes:0,diferencaAlteracoes:0,retiradas:1,valorRetiradas:200,
        mantidas:0,valorAtual:200,valorNovo:100,porMes:[{mes:'2026-09',entradas:1,alteracoes:0,retiradas:1,valorNovo:100}]};
    const {render,carregar,enviados}=iniciarTela((_metodo,_rota,body)=>body.acao==='prever' ?
        {escopo:body,resumo,assinatura:'assinatura-da-previa'} : {aplicada:true,resumo});
    await carregar(planilha);
    campo(render(),'09/2026').props.onChange();
    campo(render(),'Incluir despesas sem placa').props.onChange({target:{checked:false}});
    campo(render(),'TQO0H10').props.onChange({target:{checked:false}});

    await botao(render(),'Sincronizar competências').props.onClick();
    assert.equal(enviados.length,1);
    assert.equal(enviados[0].rota,'/admin/despesas/sincronizar/previa');
    assert.equal(enviados[0].dados.acao,'prever');
    assert.equal(enviados[0].dados.incluirSemPlaca,false);
    assert.deepEqual([...enviados[0].dados.meses],['2026-09']);
    assert.deepEqual([...enviados[0].dados.placasArquivo],['IZD7A08','TQO0H10']);
    assert.deepEqual([...enviados[0].dados.placasSelecionadas],['IZD7A08']);
    assert.deepEqual(Array.from(enviados[0].dados.linhas,l=>l.valor),[100]);
    assert.ok(nos(render()).some(n=>n.props.titulo==='Prévia da sincronização'));
    assert.match(texto(render()),/Placas desmarcadas.*TQO0H10/);

    await botao(render(),'Aplicar sincronização').props.onClick();
    assert.equal(enviados.length,2);
    assert.equal(enviados[1].dados.acao,'aplicar');
    assert.equal(enviados[1].dados.assinatura,'assinatura-da-previa');
    assert.match(texto(render()),/Sincronização concluída/);
});
