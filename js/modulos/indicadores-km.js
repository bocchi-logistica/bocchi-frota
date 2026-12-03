const ROTA_INDICADOR_KM = '/admin/indicadores/km';
const numeroIndicadorKm = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format;
const dataIndicadorKm = data => data ? data.split('-').reverse().join('/') : '—';
const litrosIndicadorKm = valor => valor == null ? '—' : numeroIndicadorKm(valor)+' L';
const distanciaIndicadorKm = valor => valor == null ? '—' : numeroIndicadorKm(valor)+' km';
const razaoIndicadorKm = (valor,divisor,formato,sufixo) => divisor>0 ? formato(valor/divisor)+sufixo : '—';

function IndicadorKmConsumo({ filtroPlaca }) {
    const h = React.createElement;
    const mesAtual = HOJE.slice(0,7);
    const inicioAno = mesAtual.slice(0,4)+'-01';
    const [inicio,setInicio] = React.useState(inicioAno);
    const [fim,setFim] = React.useState(mesAtual);
    const {placas,mudar:setPlacas} = filtroPlaca;
    const [tipos,setTipos] = React.useState([]);
    const [revisao,setRevisao] = React.useState(0);
    const [consulta,setConsulta] = React.useState(null);
    const [formulario,setFormulario] = React.useState(null);
    const [historico,setHistorico] = React.useState(null);
    const [aviso,setAviso] = React.useState('');
    const indice = mes => Number(mes.slice(0,4))*12+Number(mes.slice(5));
    const valido = inicio && fim && inicio<=fim && indice(fim)-indice(inicio)<12;
    const chave = [inicio,fim,revisao].join('/');
    React.useEffect(()=>{
        if (!valido) return;
        let ativo = true;
        const filtro = new URLSearchParams({competencia:inicio,ateCompetencia:fim});
        ApiService._req('GET',ROTA_INDICADOR_KM+'?'+filtro)
            .then(dados=>{if(ativo)setConsulta({chave,dados});})
            .catch(e=>{if(ativo)setConsulta({chave,erro:e.message});});
        return ()=>{ativo=false;};
    },[chave,valido,inicio,fim]);

    const atual = consulta?.chave===chave ? consulta : null;
    const dados = atual?.dados;
    const veiculos = dados?.veiculos || [];
    const linhas = (dados?.linhas || []).filter(l=>(!placas.length||placas.includes(l.placa))&&(!tipos.length||tipos.includes(l.tipo)));
    const ordenadas = [...linhas].sort((a,b)=>b.mes.localeCompare(a.mes)||a.placa.localeCompare(b.placa));
    const soma = (itens,campo) => itens.reduce((s,l)=>s+(l[campo]??0),0);
    const comKm = linhas.filter(l=>l.km!=null);
    const comConsumo = linhas.filter(l=>l.litros!=null);
    const comAmbos = comKm.filter(l=>l.litros>0);
    const selecao = (nome,selecionados,mudar,opcoes) => h(FiltroMultiploIndicadores,{nome,selecionados,mudar,opcoes});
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
        setRevisao(v=>v+1);
    }
    const kpis = [
        ['KM rodados',comKm.length?distanciaIndicadorKm(soma(comKm,'km')):'—',comKm.length+' de '+linhas.length+' placas/mês com KM'],
        ['Litros abastecidos',litrosIndicadorKm(soma(linhas,'abastecido')),'Diesel '+litrosIndicadorKm(soma(linhas,'diesel'))+' · Biodiesel '+litrosIndicadorKm(soma(linhas,'biodiesel'))],
        ['Litros consumidos',comConsumo.length?litrosIndicadorKm(soma(comConsumo,'litros')):'—',comConsumo.length+' de '+linhas.length+' placas/mês com consumo'],
        ['Média real',razaoIndicadorKm(soma(comAmbos,'km'),soma(comAmbos,'litros'),numeroIndicadorKm,' km/L'),'Placas/mês com KM e litros consumidos'],
        ['Custo de combustível',moedaDespesa(soma(linhas,'custoCombustivel')),'Abastecimentos + saldo recebido − saldo transferido'],
        ['Despesa total por KM',razaoIndicadorKm(soma(comKm,'despesa'),soma(comKm,'km'),moedaDespesa,'/km'),'Placas/mês com KM informado']
    ];
    return h(React.Fragment,null,
        h('div',{className:'ind-cabecalho'},
            h('div',null,h('h2',null,'Km e consumo da frota pesada'),h('p',null,'Quilometragem, abastecimentos e custo de combustível por competência.')),
            dados?.podeEditar && h('div',{className:'row',style:{flexWrap:'wrap',gap:8}},
                h('button',{className:'btn btn-s btn-sm',type:'button',onClick:()=>abrir('odometro')},'Registrar odômetro'),
                h('button',{className:'btn btn-p btn-sm',type:'button',onClick:()=>abrir('ajuste')},'Ajustar KM e consumo'))),
        h('div',{className:'card ind-filtros-card'},
            h('div',{className:'ind-filtros-principais'},
                h('label',null,'Competência inicial',h('input',{type:'month',value:inicio,onChange:e=>setInicio(e.target.value)})),
                h('label',null,'Competência final',h('input',{type:'month',value:fim,onChange:e=>setFim(e.target.value)})),
                selecao('Placa',placas,setPlacas,veiculos.map(v=>[v.placa,v.placa])),
                selecao('Tipo de veículo',tipos,setTipos,[...new Set(veiculos.map(v=>v.tipo).filter(Boolean))].sort().map(t=>[t,t]))),
            h('div',{className:'ind-acoes'},
                h('button',{className:'btn btn-s',type:'button',onClick:()=>{setInicio(inicioAno);setFim(mesAtual);setPlacas([]);setTipos([]);}},'Limpar filtros'),
                h('button',{className:'btn btn-p',type:'button',onClick:()=>setRevisao(v=>v+1)},'Atualizar dados'))),
        aviso && h('p',{role:'status'},aviso),
        !valido && h('p',{role:'alert',className:'erro-box'},'Selecione um período de até 12 competências.'),
        valido && !atual && h('p',{role:'status'},'Carregando quilometragem e combustível…'),
        atual?.erro && h('p',{role:'alert',className:'erro-box'},atual.erro),
        dados && h('div',{className:'ind-kpis'},kpis.map(([titulo,valor,nota],i)=>
            h('div',{key:titulo,className:'card ind-kpi'+(i===0?' ind-destaque':'')},
                h('span',{className:'ind-kpi-titulo'},titulo),h('strong',{className:'ind-valor'},valor),h('small',null,nota)))),
        dados && h('details',{className:'card ind-grafico',open:true},
            h('summary',null,'Conferir por placa e mês ('+ordenadas.length+')'),
            ordenadas.length ? tabelaIndicadorDespesas(
                ['Mês','Placa','KM rodados','Litros abastecidos','Litros consumidos','KM/L','Saldo recebido','Saldo transferido',
                    'Custo do combustível','Combustível por KM','Despesa total por KM','Ações'],
                ordenadas.map(l=>[l.placa+l.mes,competenciaDespesa(l.mes),botaoPlacaIndicadores(filtroPlaca,l.placa),distanciaIndicadorKm(l.km),
                    litrosIndicadorKm(l.abastecido),litrosIndicadorKm(l.litros),l.km==null?'—':razaoIndicadorKm(l.km,l.litros,numeroIndicadorKm,''),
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
                    h('p',{className:'muted'},'O saldo no tanque transfere o custo para o mês seguinte. Preencha a correção de litros apenas se precisar corrigir o consumo informado.')),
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
