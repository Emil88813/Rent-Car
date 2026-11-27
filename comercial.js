'use strict';
// Los importes se guardan en centavos para mantener exactos los saldos.
const tarifas = {G641912:5500, G618452:6500, G592817:9500};
const moneda = centavos => 'US$'+(centavos/100).toFixed(2);
const garantiaBase = 50000;
const valor = id => porId(id).value;
const informar = texto => { porId('avisos').textContent=texto; };
const diasEntre = (inicio,fin) => (Date.parse(fin)-Date.parse(inicio))/86400000;
const pagos = r => r.cobros.reduce((s,c)=>s+c.pago,0);
const depositos = r => r.cobros.reduce((s,c)=>s+c.garantia,0);
const clienteDe = r => clientes.find(c=>c.id===r.cliente);
const reservaElegida = id => reservas.find(r=>r.id===valor(id));
const activaDe = a => reservas.find(r=>r.placa===a?.placa && r.estado==='En curso');
function edadEn(nacimiento,fecha) {
  return Number(fecha.slice(0,4))-Number(nacimiento.slice(0,4))-
    Number(fecha.slice(5)<nacimiento.slice(5));
}
function cotizar() {
  const dias=diasEntre(valor('retiro'),valor('regreso'));
  if (!Number.isInteger(dias) || dias<1) return null;
  const tarifa=tarifas[valor('autoReserva')], seguro=Number(valor('seguro'))*100, entrega=Number(valor('lugar'))*100;
  const total=dias*(tarifa+seguro)+entrega;
  return {dias,tarifa,seguro,entrega,total,minimo:Math.ceil(total/20)};
}
function impedimento(a,inicio,fin,id) {
  if(a.correctivo || a.limpieza) return 'La unidad está pendiente de reparación o limpieza.';
  if(a.alquilado) {
    const activa=activaDe(a);
    if(!activa || inicio<activa.fin || inicio<=hoy()) return 'El vehículo está alquilado para ese período.';
  }
  if(a.mensual && a.mensual.inicio<fin && (inicio<=a.mensual.fin || a.mensual.fin<hoy()))
    return 'El vehículo tiene mantenimiento mensual pendiente en ese período.';
  if(reservas.some(r=>r.id!==id && r.placa===a.placa && ['En curso','Confirmada'].includes(r.estado) && inicio<r.fin && r.inicio<fin))
    return 'Ya existe una reserva confirmada para esa placa y esas fechas.';
  return '';
}
function seleccion(id,items) {
  const el=porId(id), antes=el.value;
  el.replaceChildren(...items.map(([v,t])=>new Option(t,v)));
  if(items.some(([v])=>v===antes)) el.value=antes;
}
function lista(id,textos,vacio) {
  porId(id).replaceChildren(...(textos.length?textos:[vacio]).map(t=>{
    const p=elemento('p',t); p.className='registro';return p;
  }));
}
function actualizarCotizacion() {
  const c=cotizar();
  porId('cotizacion').textContent=c?
    c.dias+' día(s) × '+moneda(c.tarifa)+' + seguro '+moneda(c.seguro*c.dias)+' + entrega '+moneda(c.entrega)+
    ' = '+moneda(c.total)+' · Anticipo mínimo '+moneda(c.minimo)+' · Garantía al retirar '+moneda(garantiaBase):'Elige un retiro y una devolución posterior.';
}
function cuenta() {
  const r=reservaElegida('reservaPago');
  porId('cuenta').textContent=r?'Alquiler pendiente '+moneda(r.total-pagos(r))+' · Garantía por recibir '+moneda(r.garantia-depositos(r)):'Sin reservas pendientes de cobro.';
}
function mostrarLiquidacion() {
  const r=activaDe(seleccionado('alquiler'));
  porId('liquidacion').hidden=!r;
  if(!r) return;
  const cargo=Math.round(Number(valor('cargoFinal'))*100), deposito=depositos(r);
  porId('neto').textContent='Garantía recibida '+moneda(deposito)+' · Retener '+moneda(Math.min(cargo,deposito))+
    ' · Devolver '+moneda(Math.max(0,deposito-cargo))+' · Cobrar excedente '+moneda(Math.max(0,cargo-deposito));
}
function cerrarRenta(a) {
  const r=activaDe(a);
  if(!r) return true; // Alquiler de ejemplo anterior al módulo de reservas.
  const cargos=Math.round(Number(valor('cargoFinal'))*100);
  const concepto=valor('conceptoFinal').trim();
  if(!Number.isSafeInteger(cargos)||cargos<0||!porId('liquidado').checked||(cargos>0&&!concepto)){
    informar('Comprueba los cargos, describe su concepto y confirma la liquidación.');return false;
  }
  const deposito=depositos(r);
  r.cierre={fecha:hoy(),cargos,concepto,retenido:Math.min(deposito,cargos),devuelto:Math.max(0,deposito-cargos),excedente:Math.max(0,cargos-deposito)};
  r.estado='Finalizada'; return true;
}
function mostrarComercial() {
  seleccion('clienteReserva',clientes.map(c=>[c.id,c.nombre]));
  opciones('autoReserva',autos);
  const etiqueta=r=>[r.id,r.id+' · '+clienteDe(r).nombre+' · '+r.placa];
  seleccion('reservaPago',reservas.filter(r=>['Pendiente','Confirmada'].includes(r.estado)&&(pagos(r)<r.total||depositos(r)<r.garantia)).map(etiqueta));
  seleccion('reservaSalida',reservas.filter(r=>r.estado==='Confirmada').map(etiqueta));
  seleccion('documento',reservas.map(etiqueta));verComprobante();
  actualizarCotizacion();cuenta();
  const ingresos=reservas.reduce((s,r)=>s+pagos(r)+(r.cierre?.cargos||0),0);
  porId('metricas').replaceChildren(...[
    ['Disponibles ahora',autos.filter(a=>estado(a)==='Disponible'&&!reservas.some(r=>r.placa===a.placa&&r.estado==='Confirmada'&&r.inicio<=hoy()&&hoy()<r.fin)).length],
    ['Alquileres activos',autos.filter(a=>a.alquilado).length],['Reservas confirmadas',reservas.filter(r=>r.estado==='Confirmada').length],['Cobros acumulados',moneda(ingresos)]
  ].map(([t,n])=>{const el=elemento('article',t);el.append(elemento('strong',n));return el;}));
  porId('resumenDia').textContent='Santiago · '+hoy()+' · '+autos.length+' vehículos en flota';
  lista('unidadesPanel',autos.map(a=>a.modelo+' · '+a.placa+' · '+(estado(a)==='Disponible'&&reservas.some(r=>r.placa===a.placa&&r.estado==='Confirmada'&&r.inicio<=hoy()&&hoy()<r.fin)?'Reservado':estado(a))+' · '+moneda(tarifas[a.placa])+'/día'),'Sin unidades');
  lista('agenda',reservas.filter(r=>r.estado==='Confirmada').sort((a,b)=>a.inicio.localeCompare(b.inicio)).map(r=>r.inicio+' · '+etiqueta(r)[1]),'Las entregas aparecerán al confirmar una reserva.');
  lista('directorio',clientes.map(c=>c.nombre+' · Licencia hasta '+c.licencia+' · Reservas: '+(reservas.filter(r=>r.cliente===c.id).map(r=>r.id).join(', ')||'0')),'Sin clientes');
  lista('listaReservas',reservas.slice().reverse().map(r=>etiqueta(r)[1]+' · '+r.inicio+' a '+r.fin+' · '+r.estado+' · Total '+moneda(r.total)+' · Saldo '+moneda(r.total-pagos(r))),'Aún no hay reservas.');
  const lineas=[];
  for(const r of reservas) {
    for(const c of r.cobros) lineas.push(c.fecha+' · '+r.id+' · '+c.metodo+' · Alquiler '+moneda(c.pago)+' · Garantía '+moneda(c.garantia));
    if(r.cierre) lineas.push(r.cierre.fecha+' · '+r.id+' · Cierre · Cargos '+moneda(r.cierre.cargos)+' · Garantía devuelta '+moneda(r.cierre.devuelto)+' · Excedente '+moneda(r.cierre.excedente));
  }
  lista('movimientos',lineas.reverse(),'Aún no hay movimientos.');
}
function verComprobante() {
  const r=reservaElegida('documento');
  porId('imprimir').disabled=!r;
  lista('desglose',r?[
    r.id+' · '+clienteDe(r).nombre+' · '+r.placa+' · '+r.inicio+' a '+r.fin,
    r.dias+' días × '+moneda(r.tarifa)+' · Base '+moneda(r.dias*r.tarifa),
    'Seguro '+moneda(r.seguro*r.dias)+' · Entrega '+moneda(r.entrega),
    'Total del alquiler '+moneda(r.total)+' · Pagado '+moneda(pagos(r))+' · Saldo '+moneda(r.total-pagos(r)),
    'Cargos de cierre '+moneda(r.cierre?.cargos||0)+' · Comprobante de práctica sin valor fiscal.'
  ]:[],'Selecciona una reserva para ver el detalle.');
}
function iniciarComercial() {
  porId('documento').onchange=verComprobante;
  porId('imprimir').onclick=()=>window.print();
  const formCliente=porId('altaCliente');
  formCliente.onsubmit=e=>{
    e.preventDefault();
    const f=new FormData(formCliente), nombre=f.get('nombre').trim(), nacimiento=f.get('nacimiento'), licencia=f.get('licencia');
    if(!nombre||edadEn(nacimiento,hoy())<21||licencia<hoy()) return informar('Comprueba nombre, edad mínima de 21 años y vigencia de licencia.');
    clientes.push({id:'C-'+(clientes.length+1),nombre,nacimiento,licencia});formCliente.reset();guardar('Cliente registrado.');
  };
  porId('retiro').min=hoy(); porId('retiro').value=hoy();
  porId('altaReserva').oninput=actualizarCotizacion;
  porId('altaReserva').onsubmit=e=>{
    e.preventDefault();
    const c=cotizar(), a=seleccionado('autoReserva'), cliente=clientes.find(c=>c.id===valor('clienteReserva')),inicio=valor('retiro'),fin=valor('regreso');
    if(!c||inicio<hoy()||cliente.licencia<inicio||edadEn(cliente.nacimiento,hoy())<21) return informar('Revisa las fechas y la vigencia de la licencia para el retiro.');
    const bloqueo=impedimento(a,inicio,fin);
    if(bloqueo) return informar(bloqueo);
    const id='FRC-'+(1053+reservas.length);
    reservas.push({...c,id,cliente:cliente.id,placa:a.placa,inicio,fin,garantia:garantiaBase,estado:'Pendiente',cobros:[]});
    guardar(id+' creada. Registra el anticipo en Finanzas.');porId('reservaPago').value=id;cuenta();location.hash='finanzas';
  };
  porId('reservaPago').onchange=cuenta;
  porId('cobro').onsubmit=e=>{
    e.preventDefault(); const r=reservaElegida('reservaPago');
    if(!r) return;
    const pago=Math.round(Number(valor('importe'))*100), garantia=Math.round(Number(valor('deposito'))*100);
    if(!Number.isSafeInteger(pago)||!Number.isSafeInteger(garantia)||pago<0||garantia<0||pago+garantia===0||pago>r.total-pagos(r)||garantia>r.garantia-depositos(r)) return informar('Comprueba los importes y los saldos pendientes.');
    if(r.estado==='Pendiente'){
      if(r.inicio<hoy() || pago<r.minimo) return informar('Revisa la fecha y el anticipo mínimo de '+moneda(r.minimo)+'.');
      const bloqueo=impedimento(autos.find(a=>a.placa===r.placa),r.inicio,r.fin,r.id);
      if(bloqueo) return informar(bloqueo);
      r.estado='Confirmada';
    }
    r.cobros.push({fecha:hoy(),metodo:valor('metodo'),pago,garantia});
    porId('importe').value=0;porId('deposito').value=0;guardar('Cobro registrado para '+r.id+'.');
  };
  porId('despacho').onsubmit=e=>{
    e.preventDefault();const r=reservaElegida('reservaSalida');
    if(!r) return;
    const a=autos.find(a=>a.placa===r.placa), km=porId('kmSalida').valueAsNumber;
    if(hoy()<r.inicio||hoy()>=r.fin||estado(a)!=='Disponible'||pagos(r)!==r.total||depositos(r)!==r.garantia||
      clienteDe(r).licencia<hoy()||!Number.isInteger(km)||km<a.km||!porId('acta').checked||!porId('contrato').checked)
      return informar('Verifica fecha, disponibilidad, licencia, saldo, garantía, kilometraje (mínimo '+a.km+' km), contrato y acta.');
    a.alquilado=true;a.km=km;a.nivelSalida=Number(valor('nivelSalida'));r.estado='En curso';
    r.salida={fecha:hoy(),km,nivel:a.nivelSalida,contratoFirmado:true,actaRevisada:true};
    e.target.reset();guardar('Vehículo entregado. La renta aparece en Devoluciones.');location.hash='devoluciones';porId('alquiler').value=a.placa;salida();
  };
  porId('cargoFinal').oninput=mostrarLiquidacion;
  for(let n=8;n>=0;n--) porId('nivelSalida').add(new Option(n+'/8',n));
}
