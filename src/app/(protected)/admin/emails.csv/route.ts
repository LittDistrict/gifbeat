import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function GET() {
	const supabase = createSupabaseServerClient()
	const { data } = await supabase.from('emails').select('*').order('created_at', { ascending: false })
	const headers = ['address', 'created_at']
	const csv = [headers.join(','), ...(data ?? []).map((r) => headers.map((k) => JSON.stringify((r as any)[k] ?? '')).join(','))].join('\n')
	return new NextResponse(csv, {
		headers: {
			'Content-Type': 'text/csv',
			'Content-Disposition': 'attachment; filename="emails.csv"',
		},
	})
}


