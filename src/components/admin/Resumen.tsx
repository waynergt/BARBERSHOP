// Panel → Resumen: cómo le fue al negocio en un mes (ganancias, servicios, clientes, días más llenos).
import { useEffect, useState } from 'react';
import { obtenerCitasEntre, estadoDeCita, type Cita } from '../../services/citas';
import { fechaLocal, diaDeSemana } from '../../utils/horarios';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const rangoMes = (anio: number, mes: number) => {
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  const mm = String(mes + 1).padStart(2, '0');
  return [`${anio}-${mm}-01`, `${anio}-${mm}-${String(ultimo).padStart(2, '0')}`] as const;
};

// Los meses ya cargados se recuerdan (cada cita descargada cuenta para el límite diario de Firebase).
// El mes en curso se vuelve a leer a los 2 minutos; los meses pasados, a los 30.
const cacheMeses = new Map<string, { hasta: number; citas: Promise<Cita[]> }>();
const citasDelMes = (anio: number, mes: number, hoy: string) => {
  const clave = `${anio}-${mes}`;
  const guardado = cacheMeses.get(clave);
  if (!guardado || guardado.hasta < Date.now()) {
    const esActual = `${anio}-${String(mes + 1).padStart(2, '0')}` >= hoy.slice(0, 7);
    const citas = obtenerCitasEntre(...rangoMes(anio, mes));
    cacheMeses.set(clave, { hasta: Date.now() + (esActual ? 2 : 30) * 60_000, citas });
    citas.catch(() => cacheMeses.delete(clave));
  }
  return cacheMeses.get(clave)!.citas;
};

interface Datos {
  ingresos: number; atendidas: number; agendadas: number; canceladas: number; noVino: number;
  servicios: [string, number][]; clientes: { nombre: string; visitas: number; gastado: number }[];
  porDia: number[];
}

const calcular = (citas: Cita[], hoy: string): Datos => {
  // Las reservas de la web que nadie confirmó (vencidas) no cuentan para nada
  const clientes = citas.filter(c => c.tipo !== 'bloqueo' && estadoDeCita(c) !== 'vencida');
  const activas = clientes.filter(c => c.estado !== 'cancelada');
  // Atendidas = confirmadas y marcadas como "vino", o de días anteriores sin marca (se asume que vinieron)
  const atendidas = activas.filter(c => estadoDeCita(c) === 'confirmada'
    && (c.asistio === true || (c.asistio === undefined && c.fecha < hoy)));

  const servicios = new Map<string, number>();
  activas.forEach(c => servicios.set(c.servicioNombre ?? 'Sin servicio', (servicios.get(c.servicioNombre ?? 'Sin servicio') ?? 0) + 1));

  const porCliente = new Map<string, { nombre: string; visitas: number; gastado: number }>();
  atendidas.forEach(c => {
    const clave = c.telefono || c.clienteNombre.trim().toLowerCase();
    const actual = porCliente.get(clave) ?? { nombre: c.clienteNombre, visitas: 0, gastado: 0 };
    actual.visitas++; actual.gastado += c.precio ?? 0;
    porCliente.set(clave, actual);
  });

  const porDia = [0, 0, 0, 0, 0, 0, 0];
  activas.forEach(c => { porDia[(diaDeSemana(c.fecha) + 6) % 7]++; }); // lunes primero

  return {
    ingresos: atendidas.reduce((t, c) => t + (c.precio ?? 0), 0),
    atendidas: atendidas.length,
    agendadas: activas.length,
    canceladas: clientes.length - activas.length,
    noVino: activas.filter(c => c.asistio === false).length,
    servicios: [...servicios].sort((a, b) => b[1] - a[1]),
    clientes: [...porCliente.values()].sort((a, b) => b.visitas - a.visitas || b.gastado - a.gastado).slice(0, 5),
    porDia,
  };
};

const Kpi = ({ valor, etiqueta, detalle, color = 'text-white' }: { valor: React.ReactNode; etiqueta: string; detalle?: React.ReactNode; color?: string }) => (
  <div className="tarjeta-vidrio rounded-2xl p-4">
    <span className={`block text-2xl font-black leading-none ${color}`}>{valor}</span>
    <span className="block text-[10px] text-zinc-400 uppercase tracking-[0.15em] font-bold mt-2">{etiqueta}</span>
    {detalle && <span className="block text-[11px] text-zinc-500 mt-0.5">{detalle}</span>}
  </div>
);

/** Barra horizontal: una sola tinta (rojo), punta redondeada, número en color de texto. */
const BarraH = ({ etiqueta, valor, max, sufijo = '' }: { etiqueta: string; valor: number; max: number; sufijo?: string }) => (
  <li className="group" title={`${etiqueta}: ${valor}${sufijo}`}>
    <div className="flex justify-between gap-3 text-xs mb-1">
      <span className="text-zinc-300 truncate">{etiqueta}</span>
      <span className="text-zinc-100 font-bold tabular-nums">{valor}{sufijo}</span>
    </div>
    <div className="h-2 rounded-full bg-white/5">
      <div className="h-full rounded-full bg-red-500 group-hover:bg-red-400 transition-colors" style={{ width: `${max ? Math.max((valor / max) * 100, 3) : 0}%` }} />
    </div>
  </li>
);

export default function Resumen() {
  const hoy = fechaLocal();
  const [anio, setAnio] = useState(() => Number(hoy.slice(0, 4)));
  const [mes, setMes] = useState(() => Number(hoy.slice(5, 7)) - 1);
  const [datos, setDatos] = useState<{ actual: Datos; anterior: Datos } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelado = false;
    const prev = mes === 0 ? [anio - 1, 11] : [anio, mes - 1];
    Promise.all([citasDelMes(anio, mes, hoy), citasDelMes(prev[0], prev[1], hoy)])
      .then(([a, b]) => {
        if (cancelado) return;
        // Mes en curso: se compara contra los MISMOS días del mes anterior (1 al día de hoy), no contra el mes completo
        const enCurso = `${anio}-${String(mes + 1).padStart(2, '0')}` === hoy.slice(0, 7);
        const anteriorComparable = enCurso ? b.filter(c => Number(c.fecha.slice(8)) <= Number(hoy.slice(8))) : b;
        setDatos({ actual: calcular(a, hoy), anterior: calcular(anteriorComparable, hoy) });
        setError(false);
      })
      .catch(() => { if (!cancelado) setError(true); });
    return () => { cancelado = true; setDatos(null); };
  }, [anio, mes, hoy]);

  const mover = (delta: number) => {
    const d = new Date(anio, mes + delta, 1);
    setAnio(d.getFullYear()); setMes(d.getMonth());
  };
  const esFuturo = `${anio}-${String(mes + 1).padStart(2, '0')}` >= hoy.slice(0, 7);
  const mesActual = `${anio}-${String(mes + 1).padStart(2, '0')}` === hoy.slice(0, 7);
  const mesAnterior = mesActual ? `1–${Number(hoy.slice(8))} ${MESES[(mes + 11) % 12].slice(0, 3)}` : MESES[(mes + 11) % 12];

  const variacion = (a: number, b: number) => {
    if (!b) return null;
    const pct = Math.round(((a - b) / b) * 100);
    return <span className={pct >= 0 ? 'text-emerald-400' : 'text-red-400'}>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct)}% vs. {mesAnterior}</span>;
  };

  return (
    <div className="space-y-4">
      {/* Selector de mes */}
      <div className="flex items-center justify-between tarjeta-vidrio rounded-2xl p-2">
        <button onClick={() => mover(-1)} aria-label="Mes anterior" className="w-10 h-10 rounded-xl text-zinc-300 hover:bg-white/5 text-xl">‹</button>
        <h2 className="text-lg font-black text-white capitalize">{MESES[mes]} {anio}</h2>
        <button onClick={() => mover(1)} disabled={esFuturo} aria-label="Mes siguiente" className="w-10 h-10 rounded-xl text-zinc-300 hover:bg-white/5 text-xl disabled:opacity-30">›</button>
      </div>

      {error ? (
        <p className="tarjeta-vidrio rounded-3xl p-6 text-center text-sm text-red-300">No se pudo cargar el resumen.</p>
      ) : !datos ? (
        <p className="text-center py-16 text-zinc-500 animate-pulse">Calculando...</p>
      ) : (() => {
        const { actual: d, anterior } = datos;
        const maxServ = d.servicios[0]?.[1] ?? 0;
        const maxDia = Math.max(...d.porDia);
        const tasaFalta = d.agendadas ? Math.round((d.noVino / d.agendadas) * 100) : 0;
        return (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Kpi valor={`Q${d.ingresos.toLocaleString('es-GT')}`} etiqueta="Ganancias" color="text-emerald-400"
                detalle={variacion(d.ingresos, anterior.ingresos) ?? 'de clientes atendidos'} />
              <Kpi valor={d.atendidas} etiqueta="Clientes atendidos" detalle={variacion(d.atendidas, anterior.atendidas) ?? `${d.agendadas} citas en el mes`} />
              <Kpi valor={d.canceladas} etiqueta="Canceladas" color={d.canceladas ? 'text-red-400' : 'text-white'} />
              <Kpi valor={d.noVino} etiqueta="No vinieron" color={d.noVino ? 'text-amber-400' : 'text-white'} detalle={d.noVino ? `${tasaFalta}% de las citas` : undefined} />
            </div>

            {d.agendadas === 0 ? (
              <p className="tarjeta-vidrio rounded-3xl p-6 text-center text-sm text-zinc-400">No hubo citas este mes.</p>
            ) : (
              <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start">
                <section className="tarjeta-vidrio rounded-3xl p-5">
                  <h3 className="text-sm font-black text-white mb-4">Servicios más pedidos</h3>
                  <ul className="space-y-3">
                    {d.servicios.slice(0, 6).map(([nombre, n]) => <BarraH key={nombre} etiqueta={nombre} valor={n} max={maxServ} />)}
                  </ul>
                </section>

                <section className="tarjeta-vidrio rounded-3xl p-5">
                  <h3 className="text-sm font-black text-white mb-1">Días más llenos</h3>
                  <p className="text-[11px] text-zinc-500 mb-4">Citas por día de la semana</p>
                  <div className="flex items-end gap-2 h-32" role="img" aria-label={DIAS.map((dia, i) => `${dia}: ${d.porDia[i]}`).join(', ')}>
                    {d.porDia.map((n, i) => (
                      <div key={DIAS[i]} className="group flex-1 h-full flex flex-col justify-end items-center gap-1" title={`${DIAS[i]}: ${n} citas`}>
                        <span className={`text-[10px] tabular-nums ${n === maxDia && n > 0 ? 'text-zinc-100 font-bold' : 'text-zinc-500 opacity-0 group-hover:opacity-100'}`}>{n}</span>
                        <div className="w-full max-w-8 rounded-t-[4px] bg-red-500 group-hover:bg-red-400 transition-colors" style={{ height: `${maxDia ? Math.max((n / maxDia) * 100, n ? 4 : 0) : 0}%` }} />
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-1.5 border-t border-white/10 pt-1.5">
                    {DIAS.map(dia => <span key={dia} className="flex-1 text-center text-[10px] text-zinc-500">{dia}</span>)}
                  </div>
                </section>

                <section className="tarjeta-vidrio rounded-3xl p-5 lg:col-span-2">
                  <h3 className="text-sm font-black text-white mb-3">Clientes más fieles</h3>
                  {d.clientes.length === 0 ? (
                    <p className="text-xs text-zinc-500">Todavía no hay clientes atendidos este mes.</p>
                  ) : (
                    <ol className="space-y-2">
                      {d.clientes.map((c, i) => (
                        <li key={c.nombre + i} className="flex items-center gap-3 text-sm">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${i === 0 ? 'bg-amber-400 text-zinc-900' : 'bg-zinc-800 text-zinc-300'}`}>{i + 1}</span>
                          <span className="flex-1 min-w-0 truncate text-zinc-100 font-bold">{c.nombre}</span>
                          <span className="text-xs text-zinc-400 tabular-nums">{c.visitas} {c.visitas === 1 ? 'visita' : 'visitas'}</span>
                          <span className="text-xs text-zinc-100 font-bold tabular-nums w-14 text-right">Q{c.gastado}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            )}
          </>
        );
      })()}
    </div>
  );
}
