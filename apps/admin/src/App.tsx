import { APP_NAME } from '@nortia/shared'

const modules = [
  'Avisos y versiones de la app',
  'Reportes de fotos y lugares',
  'Tickets de soporte',
  'Exportaciones y bitácora',
]

export default function App() {
  return (
    <main className="min-h-dvh bg-map-night px-5 py-10 text-paper sm:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-champagne">
          {APP_NAME} · administración
        </p>
        <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
          El panel está tomando forma
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-paper/75">
          Aquí vivirán las herramientas del equipo. Por ahora es una base tranquila, sin
          datos reales ni conexiones activas.
        </p>

        <section className="mt-8 rounded-2xl border border-white/10 bg-map-panel p-5 shadow-xl sm:p-6">
          <h2 className="text-lg font-semibold">Lo que vendrá</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {modules.map((module) => (
              <li
                key={module}
                className="rounded-xl border border-map-line/70 bg-map-ink/40 px-4 py-3 text-base text-paper/85"
              >
                {module}
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-8 text-sm leading-relaxed text-paper/50">
          Esta pantalla todavía no pide contraseña. La protección llegará junto con el
          inicio de sesión del equipo.
        </p>
      </div>
    </main>
  )
}
