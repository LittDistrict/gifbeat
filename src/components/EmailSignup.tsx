'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { getSupabase } from '@/lib/supabase/client'

const schema = z.object({
	address: z.string().email(),
})

type FormValues = z.infer<typeof schema>

export default function EmailSignup() {
	const [submitted, setSubmitted] = useState(false)
	const {
		handleSubmit,
		register,
		formState: { isSubmitting, errors },
		reset,
	} = useForm<FormValues>({ resolver: zodResolver(schema) })

	const onSubmit = async (values: FormValues) => {
		const supabase = getSupabase()
		if (!supabase) {
			setSubmitted(true)
			reset()
			return
		}
		const { error } = await supabase.from('emails').insert({ address: values.address })
		if (!error) {
			setSubmitted(true)
			reset()
		}
	}

	return (
		<div className="w-full max-w-xl mx-auto">
			{submitted ? (
				<p className="text-center text-green-300 transition-opacity">You&apos;re in.</p>
			) : (
				<form onSubmit={handleSubmit(onSubmit)} className="flex gap-2">
					<input
						{...register('address')}
						placeholder="Enter your email"
						className="flex-1 bg-black/60 border border-white/20 rounded px-4 py-3 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30"
					/>
					<button
						type="submit"
						disabled={isSubmitting}
						className="px-5 py-3 rounded bg-white text-black font-medium hover:bg-gray-200 disabled:opacity-60"
					>
						Sign up
					</button>
				</form>
			)}
			{errors.address && (
				<p className="text-red-400 text-sm mt-2">{errors.address.message}</p>
			)}
		</div>
	)
}


