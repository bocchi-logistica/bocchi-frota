const ROTA_INDICADOR_KM = '/admin/indicadores/km';
const numeroIndicadorKm = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format;
const dataIndicadorKm = data => data ? data.split('-').reverse().join('/') : '—';
const litrosIndicadorKm = valor => valor == null ? '—' : numeroIndicadorKm(valor)+' L';
const distanciaIndicadorKm = valor => valor == null ? '—' : numeroIndicadorKm(valor)+' km';
const razaoIndicadorKm = (valor,divisor,formato,sufixo) => divisor>0 ? formato(valor/divisor)+sufixo : '—';

const COR_METAS_KM = {dentro:'#218454',fora:'#bd4237'};

function metaPonderadaKm(linhas, meta, peso, divisor) {
    if (!linhas.length || linhas.some(l=>l[meta]==null)) return null;
    const totalPeso = linhas.reduce((total,l)=>total+l[peso],0);
    return totalPeso>0 ? linhas.reduce((total,l)=>total+l[meta]*l[peso],0)/totalPeso/divisor : null;
}

function situacaoMetaKm(valor, meta, escala, limiteMaximo = false) {
    if (valor==null || meta==null) return 'sem';
    const desvio = Math.round(valor*escala)-Math.round(meta*escala);
    return (limiteMaximo ? desvio<=0 : desvio>=0) ? 'dentro' : 'fora';
}

function resumirIndicadoresKm(linhas) {
    const soma = (itens,campo) => itens.reduce((total,l)=>total+(l[campo] ?? 0),0);
    const comKm = linhas.filter(l=>l.km!=null);
    const comCusto = comKm.filter(l=>l.temDespesas!==false);
    const comConsumo = linhas.filter(l=>l.litros!=null);
    const comAmbos = comKm.filter(l=>l.litros>0);
    const km = comKm.length ? soma(comKm,'km') : null;
    const kmComCusto = soma(comCusto,'km');
    const litrosComparaveis = soma(comAmbos,'litros');
    const custoKm = kmComCusto>0 ? soma(comCusto,'despesa')/kmComCusto : null;
    const consumo = litrosComparaveis>0 ? soma(comAmbos,'km')/litrosComparaveis : null;
    const metaCustoKm = metaPonderadaKm(comCusto,'metaCustoCentavos','km',100);
    const metaConsumo = metaPonderadaKm(comAmbos,'metaConsumoMilesimos','litros',1000);
    return {
        km,custoKm,consumo,metaCustoKm,metaConsumo,
        consumoEstimado:comAmbos.some(l=>l.consumoEstimado),
        situacaoCusto:situacaoMetaKm(custoKm,metaCustoKm,100,true),
        situacaoConsumo:situacaoMetaKm(consumo,metaConsumo,1000),
        diesel:soma(linhas,'diesel'), biodiesel:soma(linhas,'biodiesel'),
        abastecido:soma(linhas,'abastecido'),
        consumido:comConsumo.length ? soma(comConsumo,'litros') : null,
        incluiLitrosEstimados:comConsumo.some(l=>l.consumoEstimado),
        custoCombustivel:soma(linhas,'custoCombustivel')
    };
}

function agruparIndicadoresKm(linhas, campo) {
    const grupos = new Map();
    for (const linha of linhas) {
        const id = linha[campo];
        if (!grupos.has(id)) grupos.set(id,[]);
        grupos.get(id).push(linha);
    }
    return [...grupos].map(([id,itens])=>({id,...resumirIndicadoresKm(itens)}));
}

function PainelGraficosKm({ linhas,filtroPlaca }) {
    const h = React.createElement;
    const placas = agruparIndicadoresKm(linhas,'placa');
    const meses = agruparIndicadoresKm(linhas,'mes').sort((a,b)=>a.id.localeCompare(b.id));
    const classificar = campo => placas.filter(l=>l[campo]!=null)
        .sort((a,b)=>b[campo]-a[campo] || a.id.localeCompare(b.id));
    const formatoCusto = v=>moedaDespesa(v)+'/km';
    const formatoConsumo = v=>numeroIndicadorKm(v)+' km/L';
    const vazio = h('p',{className:'muted'},'Sem dados para calcular neste recorte.');
    function barras(titulo,campo,formato,cor,porPlaca) {
        const custo = campo==='custoKm';
        const selecionados = porPlaca ? classificar(campo) : meses.filter(l=>l[campo]!=null);
        const min = Math.min(0,...selecionados.map(l=>l[campo]));
        const max = Math.max(0,...selecionados.map(l=>l[campo]));
        const escala = max-min || 1;
        return h('section',{className:'card ind-km-grafico','aria-label':titulo},
            h('h3',null,titulo),
            selecionados.length ? h('div',{className:'ind-km-barras'},
                selecionados.map(l=>{
                    const valor = l[campo];
                    const nome = porPlaca ? l.id : competenciaDespesa(l.id);
                    const medida = formato(valor);
                    const meta = custo ? l.metaCustoKm : l.metaConsumo;
                    const situacao = custo ? l.situacaoCusto : l.situacaoConsumo;
                    const corBarra = COR_METAS_KM[situacao] || cor;
                    const origem = !custo && l.consumoEstimado ? ' · Inclui consumo estimado' : '';
                    const descricao = meta==null ? medida+origem : medida+origem+' · Meta '+formato(meta)+' · '+
                        (situacao==='dentro'?'Dentro da meta':'Fora da meta');
                    const acao = porPlaca ? acaoFiltroPlaca(filtroPlaca,l.id) : {};
                    return h(porPlaca?'button':'div',{key:l.id,className:'ind-km-coluna',title:nome+' · '+descricao,
                        ...acao,...(porPlaca?{'aria-description':descricao}:{})},
                        h('strong',{className:'ind-km-medida num'},medida),
                        h('span',{className:'ind-km-pista','aria-hidden':true},
                            h('span',{className:'ind-km-origem',style:{bottom:-min/escala*100+'%'}}),
                            h('span',{className:'ind-km-preenchimento',style:{background:corBarra,
                                bottom:(Math.min(0,valor)-min)/escala*100+'%',height:Math.abs(valor)/escala*100+'%'}})),
                        h('span',{className:'ind-km-eixo'},nome));
                })) : vazio);
    }
    const ranking = classificar('km');
    const maiorKm = Math.max(1,...ranking.map(l=>l.km));
    const temMetas = [...placas,...meses].some(l=>l.metaCustoKm!=null || l.metaConsumo!=null);
    return h('div',{className:'ind-km-graficos'},
        temMetas && h('div',{className:'ind-legenda ind-km-legenda'},
            h('span',null,h('i',{style:{background:COR_METAS_KM.dentro},'aria-hidden':true}),'Dentro da meta'),
            h('span',null,h('i',{style:{background:COR_METAS_KM.fora},'aria-hidden':true}),'Fora da meta'),
            h('small',null,'As metas são configuradas por tipo de veículo.')),
        barras('Custo por km por veículo','custoKm',formatoCusto,'#315b83',true),
        barras('Custo mensal por km','custoKm',formatoCusto,'#315b83',false),
        barras('Consumo médio por veículo','consumo',formatoConsumo,'#24755b',true),
        barras('Consumo médio por mês','consumo',formatoConsumo,'#24755b',false),
        h('section',{className:'card ind-km-grafico ind-km-ranking','aria-label':'Total de KM rodados por veículo'},
            h('h3',null,'Total de KM rodados por veículo'),
            ranking.length ? h('div',{className:'ind-km-ranking-lista'},ranking.map(l=>h('button',{
                key:l.id,className:'ind-km-ranking-linha',...acaoFiltroPlaca(filtroPlaca,l.id),
                'aria-description':distanciaIndicadorKm(l.km)},
                h('strong',null,l.id),
                h('span',{className:'ind-barra','aria-hidden':true},
                    h('span',{style:{width:l.km/maiorKm*100+'%',background:'#24755b'}})),
                h('span',{className:'num'},distanciaIndicadorKm(l.km))))) : vazio));
}

function IndicadorKmConsumo({ inicio,fim,filtros,filtroPlaca,barraFiltros,periodoValido:valido,atual,atualizar }) {
    const h = React.createElement;
    const {placa:placas,motorista} = filtros;
    const [formulario,setFormulario] = React.useState(null);
    const [historico,setHistorico] = React.useState(null);
    const [aviso,setAviso] = React.useState('');
    const dados = atual?.dados;
    const veiculos = dados?.veiculos || [];
    const linhas = (dados?.linhas || []).filter(l=>{
        if (!veiculoNosFiltrosIndicadores(l,filtros)) return false;
        const temMotorista = l.motoristas?.length ? l.motoristas.some(m=>motorista.includes(m.id)) : motorista.includes('sem');
        if (motorista.length && !temMotorista) return false;
        if (!filtros.situacaoMetas.length) return true;
        const {situacaoCusto,situacaoConsumo} = resumirIndicadoresKm([l]);
        const situacoes = [situacaoCusto,situacaoConsumo];
        const situacao = situacoes.includes('fora') ? 'fora' : situacoes.includes('dentro') ? 'dentro' : 'sem';
        return filtros.situacaoMetas.includes(situacao);
    });
    const ordenadas = [...linhas].sort((a,b)=>b.mes.localeCompare(a.mes)||a.placa.localeCompare(b.placa));
    const resumo = resumirIndicadoresKm(linhas);
    function abrir(acao,linha) {
        setAviso('');
        setFormulario({
            acao, placa:linha?.placa || (placas.length===1 ? placas[0] : ''), mes:linha?.mes || fim
        });
    }
    function salvo(acao) {
        setFormulario(null);
        setHistorico(null);
        setAviso(acao==='odometro'?'Leitura registrada.':'Ajuste salvo. Despesas e Resultado Final já consultam o novo valor.');
        atualizar();
    }
    const notaConsumo = resumo.consumoEstimado ? 'Inclui estimativa por abastecimentos e saldos' :
        resumo.consumo==null ? 'Aguardando KM e litros para o mesmo veículo e mês' : 'Consumo informado';
    const metaConsumo = resumo.metaConsumo==null ? '' : ' · Meta mínima '+numeroIndicadorKm(resumo.metaConsumo)+' km/L';
    const kpis = [
        ['Custo por km',resumo.custoKm==null?'—':moedaDespesa(resumo.custoKm)+'/km',
            resumo.metaCustoKm==null?'Despesas ÷ KM nas competências com ambos apurados':
                'Meta máxima '+moedaDespesa(resumo.metaCustoKm)+'/km',resumo.situacaoCusto],
        ['Consumo médio',resumo.consumo==null?'—':numeroIndicadorKm(resumo.consumo)+' km/L',
            notaConsumo+metaConsumo,resumo.situacaoConsumo],
        ['Total de KM rodados',distanciaIndicadorKm(resumo.km),'Soma das competências com quilometragem apurada'],
        ['Volume de diesel abastecido',litrosIndicadorKm(resumo.diesel),'Biodiesel abastecido '+litrosIndicadorKm(resumo.biodiesel)]
    ];
    return h(React.Fragment,null,
        h('style',null,`
            .ind-km-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}
            .ind-km-graficos{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:12px}
            .ind-km-grafico h3{font-size:15px;line-height:1.4;margin:0 0 12px}
            .ind-km-barras{display:flex;overflow-x:auto;gap:6px;padding:0 2px 5px}
            .ind-km-coluna{flex:1 0 86px;display:grid;grid-template-rows:auto 105px auto;gap:5px;min-width:0;
                padding:5px 3px;color:inherit;text-align:center;border-radius:6px;font-size:11px;white-space:nowrap}
            .ind-km-medida,.ind-km-eixo{font-variant-numeric:tabular-nums}
            .ind-km-pista{position:relative;display:block}
            .ind-km-origem,.ind-km-preenchimento{position:absolute;display:block}
            .ind-km-origem{left:0;right:0;height:1px;background:var(--linha)}
            .ind-km-preenchimento{left:20%;right:20%;min-height:1px;border-radius:3px}
            .ind-km-ranking,.ind-km-legenda{grid-column:1/-1}
            .ind-km-ranking-lista{display:grid;gap:3px;max-height:270px;overflow:auto}
            .ind-km-ranking-linha{display:grid;grid-template-columns:80px minmax(18px,1fr) 90px;align-items:center;
                gap:12px;padding:6px 8px;text-align:left;border-radius:6px;font-size:12px;color:inherit}
            .ind-km-ranking-linha .num{text-align:right;white-space:nowrap}
            button:is(.ind-km-coluna,.ind-km-ranking-linha):hover,
            button:is(.ind-km-coluna,.ind-km-ranking-linha)[aria-pressed=true]{background:#e8f0eb}
            button:is(.ind-km-coluna,.ind-km-ranking-linha):focus-visible{outline:2px solid var(--mata);outline-offset:-2px}
            .ind-km-complemento{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:10px 0 0}
            .ind-km-complemento dt{color:var(--cinza);font-size:12px}
            .ind-km-complemento dd{margin:4px 0 0;font-weight:700}
            @media(max-width:850px){
                .ind-km-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
                .ind-km-graficos{grid-template-columns:minmax(0,1fr)}
            }
            @media(max-width:440px){.ind-km-complemento{grid-template-columns:minmax(0,1fr)}}
        `),
        h('div',{className:'ind-cabecalho'},
            h('div',null,h('h2',null,'Km e consumo da frota pesada'),h('p',null,'Quilometragem, abastecimentos e custo de combustível por competência.')),
            dados?.podeEditar && h('div',{className:'row',style:{flexWrap:'wrap',gap:8}},
                h('button',{className:'btn btn-s btn-sm',type:'button',onClick:()=>abrir('odometro')},'Registrar odômetro'),
                h('button',{className:'btn btn-p btn-sm',type:'button',onClick:()=>abrir('ajuste')},'Ajustar KM e consumo'))),
        barraFiltros,
        aviso && h('p',{role:'status'},aviso),
        !valido && h('p',{role:'alert',className:'erro-box'},'Selecione um período de até 12 competências.'),
        valido && !atual && h('p',{role:'status'},'Carregando quilometragem e combustível…'),
        atual?.erro && h('p',{role:'alert',className:'erro-box'},atual.erro),
        dados && motorista.length>0 && h('p',{className:'aviso-box'},
            'O motorista filtra as placas em que teve vínculo no mês. Os valores são do veículo na competência.'),
        dados && filtros.situacaoMetas.length>0 && h('p',{className:'muted'},
            'O filtro considera as metas de consumo e custo por KM da placa em cada mês.'),
        dados && h('div',{className:'ind-kpis ind-km-kpis'},kpis.map(([titulo,valor,nota,situacao],i)=>
            h('div',{key:titulo,className:'card ind-kpi'+(i===0?' ind-destaque':'')},
                h('span',{className:'ind-kpi-titulo'},titulo),
                h('strong',{className:'ind-valor',style:{color:COR_METAS_KM[situacao]}},valor),
                h('small',null,nota,COR_METAS_KM[situacao] ?
                    ' · '+(situacao==='dentro'?'Dentro da meta':'Fora da meta') : '')))),
        dados && h(PainelGraficosKm,{linhas,filtroPlaca}),
        dados && h('details',{className:'card ind-grafico'},
            h('summary',null,'Outros indicadores de combustível'),
            h('dl',{className:'ind-km-complemento'},[
                ['Total abastecido',litrosIndicadorKm(resumo.abastecido)],
                [resumo.incluiLitrosEstimados?'Total consumido (inclui estimativa)':'Total consumido',litrosIndicadorKm(resumo.consumido)],
                ['Custo de combustível',moedaDespesa(resumo.custoCombustivel)]
            ].map(([nome,valor])=>h('div',{key:nome},h('dt',null,nome),h('dd',{className:'num'},valor))))),
        dados && h('details',{className:'card ind-grafico',open:true},
            h('summary',null,'Conferir por placa e mês ('+ordenadas.length+')'),
            ordenadas.length ? tabelaIndicadorDespesas(
                ['Mês','Placa','KM rodados','Litros abastecidos','Litros consumidos','KM/L','Saldo recebido','Saldo transferido',
                    'Custo do combustível','Combustível por KM','Despesa total por KM','Ações'],
                ordenadas.map(l=>[l.placa+l.mes,competenciaDespesa(l.mes),botaoPlacaIndicadores(filtroPlaca,l.placa),distanciaIndicadorKm(l.km),
                    litrosIndicadorKm(l.abastecido),litrosIndicadorKm(l.litros)+(l.consumoEstimado?' (estimado)':''),
                    l.km==null?'—':razaoIndicadorKm(l.km,l.litros,numeroIndicadorKm,''),
                    litrosIndicadorKm(l.saldoEntrada),litrosIndicadorKm(l.saldoSaida),moedaDespesa(l.custoCombustivel),
                    razaoIndicadorKm(l.custoCombustivel,l.km,moedaDespesa,''),
                    razaoIndicadorKm(l.despesa,l.km,moedaDespesa,''),
                    h('div',{className:'row',style:{gap:6}},
                        h('button',{type:'button',className:'btn btn-s btn-sm',onClick:()=>setHistorico(l)},'Histórico'),
                        dados.podeEditar && h('button',{type:'button',className:'btn btn-s btn-sm',onClick:()=>abrir('ajuste',l)},'Ajustar'))]))
                : h('p',null,'Nenhuma movimentação no período selecionado.')),
        dados?.podeEditar && formulario && h(FormularioIndicadorKm,{key:formulario.acao+formulario.placa+formulario.mes,
            formulario,veiculos,linhas:dados.linhas,inicio,fim,fechar:()=>setFormulario(null),salvo}),
        historico && h(HistoricoIndicadorKm,{key:historico.placa+historico.mes,linha:historico,fechar:()=>setHistorico(null)}));
}

function JanelaIndicadorKm({ titulo, fechar, children }) {
    const h = React.createElement;
    const ref = React.useRef(null);
    React.useEffect(()=>{ref.current.showModal();},[]);
    return h('dialog',{ref,onCancel:e=>{e.preventDefault();fechar();},'aria-label':titulo,
        style:{position:'fixed',inset:0,margin:'auto',border:'1px solid var(--linha)',borderRadius:14,
            padding:0,width:'min(880px,94vw)',maxHeight:'90dvh'}},
        h('section',{className:'card',style:{display:'grid',gap:14}},
            h('div',{className:'ind-cabecalho'},h('h2',null,titulo),
                h('button',{type:'button',className:'btn btn-s btn-sm',onClick:fechar},'Fechar')),children));
}

function FormularioIndicadorKm({ formulario, veiculos, linhas, inicio, fim, fechar, salvo }) {
    const h = React.createElement;
    const [placa,setPlaca] = React.useState(formulario.placa);
    const [mes,setMes] = React.useState(formulario.mes);
    const [enviando,setEnviando] = React.useState(false);
    const [erro,setErro] = React.useState('');
    const odometro = formulario.acao==='odometro';
    const linha = linhas.find(l=>l.placa===placa&&l.mes===mes);
    const campo = (rotulo,name,type,props) => h('label',{key:name},rotulo,h('input',{type,name,...props}));
    async function enviar(evento) {
        evento.preventDefault();
        if (enviando) return;
        const campos = new FormData(evento.currentTarget);
        const numero = nome => campos.get(nome)===''?null:Number(campos.get(nome));
        const basico = {acao:formulario.acao,placa,motivo:campos.get('motivo')};
        const corpo = odometro ? {...basico,data:campos.get('data'),km:numero('km')} : {
            ...basico,mes,versao:linha?.versao??0,kmBase:numero('kmBase'),litrosBase:numero('litrosBase'),
            ajusteKm:numero('ajusteKm')??0,ajusteLitros:numero('ajusteLitros')??0,saldoLitros:numero('saldoLitros')??0
        };
        setEnviando(true);
        setErro('');
        try { await ApiService._req('POST',ROTA_INDICADOR_KM,corpo); salvo(formulario.acao); }
        catch(e){setErro(e.message);setEnviando(false);}
    }
    return h(JanelaIndicadorKm,{titulo:odometro?'Registrar odômetro':'Ajustar KM e consumo',fechar:enviando?()=>{}:fechar},
        h('form',{onSubmit:enviar,style:{display:'grid',gap:12}},
            h('div',{className:'ind-filtros'},
                h('label',null,'Placa',h('select',{value:placa,required:true,onChange:e=>setPlaca(e.target.value)},
                    h('option',{value:''},'Selecione a placa'),
                    veiculos.map(v=>h('option',{key:v.id,value:v.placa},v.placa+(v.ativo?'':' (inativo)'))))),
                odometro ? campo('Data da leitura','data','date',{required:true,max:HOJE,defaultValue:HOJE}) :
                    h('label',null,'Competência',h('input',{type:'month',value:mes,min:inicio,max:fim,required:true,onChange:e=>setMes(e.target.value)}))),
            odometro ? h('div',{className:'ind-filtros'},campo('KM do odômetro','km','number',{required:true,min:0,max:99999999,step:0.1})) :
                h('section',{key:placa+mes,style:{display:'grid',gap:10}},
                    h('div',{className:'ind-filtros'},
                        campo('KM rodados informados','kmBase','number',{min:0,step:'any',defaultValue:linha?.kmBase??'',placeholder:'Usar odômetro do checklist'}),
                        campo('Litros consumidos informados','litrosBase','number',{min:0,step:'any',defaultValue:linha?.litrosBase??'',placeholder:'Consumo da telemetria'}),
                        campo('Correção de KM (+/−)','ajusteKm','number',{step:'any',defaultValue:linha?.ajusteKm??0}),
                        campo('Correção de litros (+/−)','ajusteLitros','number',{step:'any',defaultValue:linha?.ajusteLitros??0}),
                        campo('Litros no tanque para o próximo mês','saldoLitros','number',{min:0,step:'0.001',defaultValue:linha?.saldoSaida??0})),
                    h('p',{className:'muted'},'Sem litros informados, o painel estima o consumo pelos abastecimentos e saldos do tanque. A correção de litros é aplicada ao consumo informado.')),
            h('label',null,'Motivo obrigatório',h('textarea',{name:'motivo',required:true,maxLength:300,rows:2,
                placeholder:odometro?'Ex.: leitura de fechamento conferida':'Ex.: ajuste da telemetria ou combustível que ficou no tanque'})),
            erro && h('p',{role:'alert',className:'erro-box'},erro),
            h('div',{className:'ind-acoes'},h('button',{type:'submit',className:'btn btn-p',disabled:enviando},enviando?'Salvando…':'Salvar'))));
}

function HistoricoIndicadorKm({ linha, fechar }) {
    const h = React.createElement;
    const [consulta,setConsulta] = React.useState(null);
    React.useEffect(()=>{
        let ativo = true;
        const filtro = new URLSearchParams({modo:'historico',placa:linha.placa,competencia:linha.mes});
        ApiService._req('GET',ROTA_INDICADOR_KM+'?'+filtro).then(dados=>{if(ativo)setConsulta({dados});})
            .catch(e=>{if(ativo)setConsulta({erro:e.message});});
        return ()=>{ativo=false;};
    },[linha.placa,linha.mes]);
    const dados = consulta?.dados;
    return h(JanelaIndicadorKm,{titulo:'Histórico · '+linha.placa+' · '+competenciaDespesa(linha.mes),fechar},
        h('p',null,'Odômetro do mês anterior '+(linha.anterior?distanciaIndicadorKm(linha.anterior.km)+' em '+dataIndicadorKm(linha.anterior.data):'—')+
            ' · Odômetro do mês '+(linha.leitura?distanciaIndicadorKm(linha.leitura.km)+' em '+dataIndicadorKm(linha.leitura.data):'—')),
        !consulta && h('p',{role:'status'},'Carregando histórico…'),
        consulta?.erro && h('p',{role:'alert',className:'erro-box'},consulta.erro),
        dados && h(React.Fragment,null,
            h('h3',null,'Leituras de odômetro'),
            dados.leituras.length ? tabelaIndicadorDespesas(['Data','KM','Origem','Referência','Motivo'],
                dados.leituras.map((l,i)=>[i,dataIndicadorKm(l.data),distanciaIndicadorKm(l.km),l.origem==='MANUAL'?'Manual':'Checklist',l.referencia,l.motivo||'—'])) :
                h('p',null,'Nenhuma leitura nas duas competências.'),
            h('h3',null,'Ajustes mensais'),
            dados.revisoes.length ? tabelaIndicadorDespesas(['Registro','KM informado','Litros informados','Ajuste KM','Ajuste L','Saldo','Custo','Nota de referência','Motivo','Responsável'],
                dados.revisoes.map(r=>[r.id,r.criadoEm.slice(0,10).split('-').reverse().join('/')+(r.id===linha.versao?' · Atual':''),
                    distanciaIndicadorKm(r.kmBase),litrosIndicadorKm(r.litrosBase),distanciaIndicadorKm(r.ajusteKm),litrosIndicadorKm(r.ajusteLitros),
                    litrosIndicadorKm(r.saldo),moedaDespesa(r.valor),[r.nota.documento,r.nota.data&&dataIndicadorKm(r.nota.data)].filter(Boolean).join(' · ')||'—',
                    r.motivo,r.responsavel||'—'])) : h('p',null,'Nenhum ajuste nesta competência.')));
}
