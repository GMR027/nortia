import { INITIAL_CITY } from '@nortia/shared'
import { MapView } from './components/MapView'
import { Attribution } from './components/Attribution'

export default function App() {
  return (
    <main className="relative h-dvh w-full overflow-hidden bg-map-night text-paper">
      <MapView />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-4 sm:justify-start sm:p-6">
        <section className="pointer-events-auto max-w-sm rounded-2xl border border-white/10 bg-map-panel/95 px-5 py-4 shadow-2xl backdrop-blur">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-champagne">
            Nortia · mapa de prueba
          </p>
          <h1 className="mt-2 text-2xl font-semibold leading-tight">
            Nortia está despegando 🚀
          </h1>
          <p className="mt-2 text-base leading-relaxed text-paper/75">
            {INITIAL_CITY.name}, {INITIAL_CITY.state}. Mapa libre, sin cuentas y sin prisa.
          </p>
        </section>
      </div>

      <Attribution />
    </main>
  )
}
