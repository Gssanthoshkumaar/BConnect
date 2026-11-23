import '@fontsource-variable/source-serif-4/wght.css'
import DawnArt from './DawnArt'

// Shared frame for the sign-in and sign-up pages: the "Dawn" artwork blurred
// behind everything, and a paper card with the artwork beside the form.
// On phones the card is form only (the blurred artwork stays behind it).
// Short windows (most Windows laptops) get tighter spacing via `short:`.
export default function AuthCard({ children }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#5F8A57] font-sans">
      <div className="fixed inset-0" aria-hidden="true">
        <DawnArt scale={0.25} density={110} className="h-full w-full scale-110 blur-2xl" />
        <div className="absolute inset-0 bg-black/10" />
      </div>

      <main id="main-content" className="relative flex min-h-screen items-center justify-center px-3 py-3 sm:px-8 sm:py-6 short:py-2">
        <div className="grid w-full max-w-[440px] gap-2.5 rounded-[28px] bg-paper p-2.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] md:max-w-[1040px] md:grid-cols-2">
          <div className="relative hidden overflow-hidden rounded-[20px] md:block">
            <DawnArt className="absolute inset-0 h-full w-full" />
          </div>
          <section className="flex flex-col px-3.5 pb-3 pt-3 sm:px-6 md:px-10 md:py-6 short:md:py-4">
            {children}
          </section>
        </div>
      </main>
    </div>
  )
}
