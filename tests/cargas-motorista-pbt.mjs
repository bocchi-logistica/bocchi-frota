import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../js/modulos/cargas-motorista.js',import.meta.url),'utf8');
const ctx = vm.createContext({brn:(n,casas)=>n.toLocaleString('pt-BR',{minimumFractionDigits:casas,maximumFractionDigits:casas})});
vm.runInContext(fonte,ctx);

test('o aviso de PBT mostra a direção da divergência e o respectivo limite',()=>{
    const limites = {limiteInferiorKg:37000,limiteSuperiorKg:44000};
    assert.equal(ctx.avisoFaixaPbtCarga({...limites,pbtMotivo:'ABAIXO_DA_FAIXA'}),'PBT abaixo do mínimo de 37,00\u00a0t');
    assert.equal(ctx.avisoFaixaPbtCarga({...limites,pbtMotivo:'ACIMA_DA_FAIXA'}),'PBT acima do limite de 44,00\u00a0t');
    assert.equal(ctx.avisoFaixaPbtCarga({...limites,pbtMotivo:''}),'PBT fora da faixa');
    assert.equal(ctx.avisoFaixaPbtCarga({pbtMotivo:'ACIMA_DA_FAIXA',limiteSuperiorKg:null}),'PBT acima do limite');
});
