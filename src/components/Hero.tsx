"use client"
import EmailSignup from './EmailSignup'
import { useState } from 'react'
import { useUser } from '@/hooks/useUser'
import { useRouter } from 'next/navigation'
import LoginModal from './LoginModal'

export default function Hero() {
	const { user, loading } = useUser()
	const router = useRouter()
	const [open, setOpen] = useState(false)

	// Show loading state if Supabase isn't configured
	if (loading) {
		return (
			<div className="relative z-10 flex flex-col items-center text-center px-6">
				<h1 className="text-6xl md:text-7xl font-bold tracking-tight">GifBeat</h1>
				<p className="text-gray-200 mt-4">Cinematic GIFs built for emotion.</p>
				<div className="mt-8 w-full">
					<div className="text-gray-400">Loading...</div>
				</div>
			</div>
		)
	}

	return (
		<div className="relative z-10 flex flex-col items-center text-center px-6">
			<h1 className="text-6xl md:text-7xl font-bold tracking-tight">GifBeat</h1>
			<p className="text-gray-200 mt-4">Cinematic GIFs built for emotion.</p>
			<div className="mt-8 w-full">
				<EmailSignup />
			</div>
			<div className="mt-6">
				<button
					onClick={() => (user ? router.push('/studio') : setOpen(true))}
					className="px-5 py-3 rounded border border-white/30 hover:bg-white/10"
				>
					Enter Studio
				</button>
			</div>
			<LoginModal open={open} onClose={() => setOpen(false)} />
		</div>
	)
}


