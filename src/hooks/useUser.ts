'use client'

import { useEffect, useMemo, useState } from 'react'
import { getSupabase } from '@/lib/supabase/client'

export function useUser() {
	const supabase = useMemo(() => getSupabase(), [])
	const [loading, setLoading] = useState(true)
	const [user, setUser] = useState<import('@supabase/supabase-js').User | null>(null)

	useEffect(() => {
		if (!supabase) {
			setLoading(false)
			return
		}
		let mounted = true
		const init = async () => {
			const { data } = await supabase.auth.getUser()
			if (mounted) {
				setUser(data.user ?? null)
				setLoading(false)
			}
		}
		init()
		const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
			setUser(session?.user ?? null)
		})
		return () => {
			mounted = false
			sub.subscription.unsubscribe()
		}
	}, [supabase])

	return { user, loading }
}


