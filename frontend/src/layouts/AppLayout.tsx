import { NavLink, Outlet } from "react-router-dom";

const NAVEGACION = [
  { to: "/", texto: "Dashboard" },
  { to: "/carteras", texto: "Cartera" },
  { to: "/modelos", texto: "Modelos" },
  { to: "/validacion", texto: "Validación del generador" },
  { to: "/simulacion", texto: "Simulación" },
  { to: "/historial", texto: "Historial y comparación" },
];

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="border-b border-slate-800 bg-slate-900 text-slate-200 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:border-b-0">
        <div className="px-5 py-5">
          <p className="text-xs uppercase tracking-widest text-indigo-300">Análisis de riesgo</p>
          <p className="mt-1 text-lg font-semibold text-white">Cartera crediticia</p>
          <p className="text-xs text-slate-400">Monte Carlo · VaR · ES</p>
        </div>
        <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
          {NAVEGACION.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
                  isActive ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`
              }
            >
              {n.texto}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl space-y-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
