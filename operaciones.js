'use strict';
const porId = id => document.getElementById(id);
const clave = 'factory-operaciones-v1';
const hoy = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
};
function mesSiguiente(fecha) {
  const [y,m,d] = fecha.split('-').map(Number);
  const fin = new Date(y,m+1,0);
  return [fin.getFullYear(),String(fin.getMonth()+1).padStart(2,'0'),String(Math.min(d,fin.getDate())).padStart(2,'0')].join('-');
}
function inicial() {
  return [['Kia Sportage LX','G641912',48210,true],['Honda CR-V EX','G618452',54280,true],['Toyota 4Runner SR5','G592817',73300,false]].map(([modelo,placa,km,alquilado]) =>
    ({modelo,placa,km,alquilado,limpieza:false,correctivo:false,proximo:hoy(),mensual:null,revisiones:[],servicios:[]}));
}
let autos = inicial();
try {
  const datos = localStorage.getItem(clave);
  if (datos) autos = JSON.parse(datos);
} catch { porId('avisos').textContent = 'El navegador solo permite trabajar durante esta sesión.'; }
let clientes=[{id:'C-1',nombre:'María Fernández',nacimiento:'1993-05-14',licencia:'2035-12-31'}], reservas=[];
try { const previo=JSON.parse(localStorage.getItem('factory-gestion-v2')); if(previo) ({autos,clientes,reservas}=previo); } catch {}
function guardar(mensaje) {
  try { localStorage.setItem('factory-gestion-v2',JSON.stringify({autos,clientes,reservas})); }
  catch { mensaje += ' · Disponible solo en esta sesión.'; }
  porId('avisos').textContent = mensaje;
  dibujar();
}
function elemento(tipo,texto) {
  const el = document.createElement(tipo);
  el.textContent = texto;
  return el;
}
function opciones(id,lista) {
  const menu = porId(id), anterior = menu.value;
  menu.replaceChildren(...lista.map(a => new Option(a.modelo+' · '+a.placa,a.placa)));
  if (lista.some(a=>a.placa===anterior)) menu.value=anterior;
}
const seleccionado = id => autos.find(a=>a.placa===porId(id).value);
function salida() {
  const a=seleccionado('alquiler');
  porId('salida').textContent=a?'Salida: '+a.km.toLocaleString('es-DO')+' km · Tanque '+(a.nivelSalida ?? 8)+'/8':'Todos los vehículos de esta práctica han sido recibidos.';
  porId('km').min=a?.km ?? 0;
  porId('recibir').disabled=!a; mostrarLiquidacion();
}
function calendario() {
  const a=seleccionado('unidad');
  porId('calendario').textContent='Próximo general: '+a.proximo+(a.mensual?' · Ya programado del '+a.mensual.inicio+' al '+a.mensual.fin:'');
}
function estado(a) {
  if (a.correctivo) return 'En mantenimiento correctivo';
  if (a.alquilado) return 'Alquilado';
  if (a.mensual && a.mensual.inicio<=hoy()) return 'En mantenimiento mensual';
  return a.limpieza?'En limpieza':'Disponible';
}
function accion(fila,texto,fn) {
  const b=elemento('button',texto); b.type='button'; b.onclick=fn; fila.append(b);
}
function dibujar() {
  opciones('alquiler',autos.filter(a=>a.alquilado)); opciones('unidad',autos);
  salida(); calendario(); mostrarComercial();
  const indicadores=porId('indicadores'); indicadores.replaceChildren();
  const historial=porId('historial'); historial.replaceChildren();
  const flota=porId('flota'); flota.replaceChildren();
  const servicios=autos.flatMap(a=>a.servicios);
  for (const [titulo,n] of [['Mensuales programados',autos.filter(a=>a.mensual).length],['Correctivos abiertos',autos.filter(a=>a.correctivo).length],['Servicios completados',servicios.length],['Pendientes de limpieza',autos.filter(a=>a.limpieza).length]]) {
    const tarjeta=elemento('article',titulo); tarjeta.append(elemento('strong',String(n))); indicadores.append(tarjeta);
  }
  for(const a of autos) {
    const fila=elemento('div',''); fila.className='registro'; flota.append(fila);
    fila.append(elemento('h3',a.modelo+' · '+a.placa),elemento('p',estado(a)+' · Próximo general: '+a.proximo));
    if(a.mensual) fila.append(elemento('p','Servicio mensual programado: '+a.mensual.inicio+' a '+a.mensual.fin));
    if(a.correctivo) accion(fila,'Completar correctivo',()=>{a.correctivo=false;a.servicios.push({tipo:'Correctivo',fecha:hoy()});guardar('Reparación y revisión final registradas.');});
    if(a.limpieza && !a.correctivo) accion(fila,'Completar limpieza',()=>{a.limpieza=false;guardar('Limpieza completada.');});
    if(a.mensual && !a.alquilado && a.mensual.inicio<=hoy()) accion(fila,'Completar general mensual',()=>{a.mensual=null;a.proximo=mesSiguiente(hoy());a.servicios.push({tipo:'General mensual',fecha:hoy()});guardar('Servicio mensual completado.');});
    for(const rev of a.revisiones) {
      const item=elemento('p',a.modelo+' · '+a.placa+' · '+rev.fecha+' · '+rev.km+' km · '+rev.nivel+'/8 · '+rev.resultado+(rev.nota?' · '+rev.nota:''));
      item.className='registro'; historial.append(item);
    }
  }
  if(!historial.children.length) historial.textContent='Todavía no hay devoluciones registradas.';
}
porId('alquiler').onchange=()=>{porId('km').value='';salida();};
porId('unidad').onchange=calendario;
porId('resultado').onchange=()=>{
  const incidencia=porId('resultado').value!=='normal';
  porId('observacion').hidden=!incidencia;porId('nota').required=incidencia;
};
porId('inspeccion').onsubmit=event=>{
  event.preventDefault();
  const a=seleccionado('alquiler'), km=porId('km').valueAsNumber, resultado=porId('resultado');
  if(!a?.alquilado || !Number.isInteger(km) || km<a.km) return;
  const nota=resultado.value==='normal'?'':porId('nota').value.trim();
  if(resultado.value!=='normal' && !nota){porId('avisos').textContent='Describe la incidencia.'; return;}
  if(!cerrarRenta(a)) return;
  a.revisiones.push({fecha:hoy(),km,nivel:porId('combustible').value,resultado:resultado.selectedOptions[0].text,nota});
  a.km=km;a.alquilado=false;a.limpieza=true;a.correctivo=resultado.value==='correctivo';
  event.target.reset(); porId('resultado').onchange(); guardar('Devolución registrada. Se creó la tarea de limpieza.');
};
porId('programar').onsubmit=event=>{
  event.preventDefault();
  const a=seleccionado('unidad'), inicio=porId('desde').value, fin=porId('hasta').value;
  if(a.alquilado || a.mensual || inicio<hoy() || fin<inicio || reservas.some(r=>r.placa===a.placa && r.estado==='Confirmada' && r.inicio<=fin && inicio<r.fin)){
    porId('avisos').textContent='Comprueba que la unidad haya vuelto, que no tenga otro general programado y que el intervalo sea válido y esté libre de reservas confirmadas.';return;
  }
  a.mensual={inicio,fin};guardar('Servicio mensual programado para '+a.placa+'.');
};
function navegar() {
  const zonas=['panel','clientes','reservas','finanzas','entregas','devoluciones','mantenimiento'];
  const destino=location.hash.slice(1);
  const id=zonas.includes(destino)?destino:'panel';
  for(const zona of zonas) porId(zona).hidden=zona!==id;
  for(const enlace of document.querySelectorAll('.sidebar nav a')) enlace.classList.toggle('activo',enlace.hash==='#'+id);
}
for(let n=8;n>=0;n--) porId('combustible').add(new Option(n+'/8',n));
porId('desde').min=hoy();porId('hasta').min=hoy();
iniciarComercial();porId('resultado').onchange();dibujar();navegar();
window.addEventListener('hashchange',navegar);
