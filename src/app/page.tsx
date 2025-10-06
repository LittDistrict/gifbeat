import Hero from "@/components/Hero";
import GifField from "@/components/GifField";

export default function Home() {
  // Use a static list of GIFs for now to avoid filesystem issues
  const gifPaths = [
    '/gifs/gif1.gif',
    '/gifs/gif2.gif',
    '/gifs/gif3.gif',
    '/gifs/gif4.gif',
    '/gifs/gif5.gif',
    '/gifs/gif6.gif',
    '/gifs/gif7.gif',
    '/gifs/gif8.gif',
    '/gifs/gif9.gif',
    '/gifs/gif10.gif',
  ]
  
  return (
    <main className="min-h-screen w-full bg-black text-white relative overflow-hidden">
      <GifField gifs={gifPaths} />
      <div className="relative z-10 flex items-center justify-center h-screen">
        <Hero />
      </div>
      <footer className="relative z-10 pb-8 text-center text-sm text-gray-400">
        © GifBeat 2025 ·
        <a href="https://instagram.com" target="_blank" rel="noreferrer" className="ml-2 underline">Instagram</a>
        <a href="https://tiktok.com" target="_blank" rel="noreferrer" className="ml-3 underline">TikTok</a>
      </footer>
    </main>
  );
}
