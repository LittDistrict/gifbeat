'use client'

import { useState } from 'react'
import { getSupabase } from '@/lib/supabase/client'

export default function LoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
	const [mode, setMode] = useState<'signin' | 'signup'>('signin')
	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const [error, setError] = useState<string | null>(null)
	const [loading, setLoading] = useState(false)

	if (!open) return null

	const submit = async () => {
		setLoading(true)
		setError(null)
		try {
			const supabase = getSupabase()
			if (!supabase) {
				setError('Supabase not configured. Add env vars to enable auth.')
				return
			}
			if (mode === 'signin') {
				const { error } = await supabase.auth.signInWithPassword({ email, password })
				if (error) setError(error.message)
				else onClose()
			} else {
				const { error } = await supabase.auth.signUp({ email, password })
				if (error) setError(error.message)
				else onClose()
			}
		} finally {
			setLoading(false)
		}
	}

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
			<div className="w-full max-w-md bg-zinc-900 border border-white/10 rounded p-6">
				<h3 className="text-lg font-semibold mb-4">{mode === 'signin' ? 'Sign in' : 'Create account'}</h3>
				<div className="space-y-3">
					<input
						type="email"
						placeholder="Email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						className="w-full bg-black/40 border border-white/10 rounded px-3 py-2"
					/>
					<input
						type="password"
						placeholder="Password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						className="w-full bg-black/40 border border-white/10 rounded px-3 py-2"
					/>
					{error && <p className="text-red-400 text-sm">{error}</p>}
					<div className="flex items-center justify-between">
						<button onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')} className="text-sm text-gray-300 underline">
							{mode === 'signin' ? 'Create account' : 'Have an account? Sign in'}
						</button>
						<div className="space-x-2">
							<button onClick={onClose} className="px-3 py-2 rounded border border-white/20">Close</button>
							<button onClick={submit} disabled={loading} className="px-3 py-2 rounded bg-white text-black disabled:opacity-60">
								{loading ? '...' : mode === 'signin' ? 'Sign in' : 'Sign up'}
							</button>
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}


