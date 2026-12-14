import { Link } from 'react-router-dom';
import { ChefHat, LayoutGrid, QrCode, Smartphone } from 'lucide-react';
import { TABLE_NUMBERS } from '../utils/api';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-950 via-stone-900 to-stone-950 px-4 py-12 text-white">
      <div className="mx-auto max-w-4xl">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-brand-300">
            <QrCode className="h-4 w-4" />
            20-Table QR Restaurant System (MERN)
          </span>
          <h1 className="mt-5 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            Saffron &amp; Stone Hotel Dining
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-stone-400">
            Complete real-time QR table ordering platform connecting guests, front-desk admin, and the kitchen display.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          <Link
            to="/menu?table=1"
            className="group rounded-3xl border border-stone-800 bg-stone-900/80 p-6 transition hover:border-brand-500/60 hover:bg-stone-900"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/20 text-brand-400">
              <Smartphone className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold">Customer Menu</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-400">
              Mobile-first digital menu with cart, GST billing, UPI/Cash checkout, live tracker &amp; rating prompt.
            </p>
            <p className="mt-4 text-xs font-bold text-brand-400 group-hover:underline">
              Open Table 1 View →
            </p>
          </Link>

          <Link
            to="/admin"
            className="group rounded-3xl border border-stone-800 bg-stone-900/80 p-6 transition hover:border-emerald-500/60 hover:bg-stone-900"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <LayoutGrid className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold">Admin Dashboard</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-400">
              20-table grid, sound order alerts, Send to Kitchen, Menu Management, and 20 QR code generator.
            </p>
            <p className="mt-4 text-xs font-bold text-emerald-400 group-hover:underline">
              Open Admin Console →
            </p>
          </Link>

          <Link
            to="/kitchen"
            className="group rounded-3xl border border-stone-800 bg-stone-900/80 p-6 transition hover:border-amber-500/60 hover:bg-stone-900"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
              <ChefHat className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold">Kitchen / Chef Display</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-400">
              Large-text KDS showing Admin-approved tickets with one-tap Mark Ready alerts.
            </p>
            <p className="mt-4 text-xs font-bold text-amber-400 group-hover:underline">
              Open Kitchen Screen →
            </p>
          </Link>
        </div>

        {/* Quick Table Links 1-20 */}
        <div className="mt-8 rounded-3xl border border-stone-800 bg-stone-900/50 p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
            Quick Jump to Any Table Menu (/menu?table=1 to 20)
          </p>
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {TABLE_NUMBERS.map((num) => (
              <Link
                key={num}
                to={`/menu?table=${num}`}
                className="rounded-xl border border-stone-800 bg-stone-900 py-2.5 text-center text-xs font-bold text-stone-200 transition hover:border-brand-500 hover:bg-brand-600 hover:text-white"
              >
                T{num}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
