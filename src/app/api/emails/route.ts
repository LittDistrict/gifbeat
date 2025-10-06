import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function POST(req: Request) {
	const supabase = createSupabaseServerClient()
	const body = await req.json()
	if (!body?.address) {
		return NextResponse.json({ error: 'address required' }, { status: 400 })
	}
	const { error } = await supabase.from('emails').insert({ address: body.address })
	if (error) return NextResponse.json({ error: error.message }, { status: 400 })
	return NextResponse.json({ ok: true })
}


