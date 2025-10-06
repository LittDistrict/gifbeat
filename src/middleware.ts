import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function middleware(req: NextRequest) {
	const res = NextResponse.next({ request: { headers: req.headers } })

	const supabase = createServerClient(
		process.env.NEXT_PUBLIC_SUPABASE_URL!,
		process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
		{
			cookies: {
				get(name: string) {
					return req.cookies.get(name)?.value
				},
				set(name: string, value: string, options: any) {
					res.cookies.set({ name, value, ...options })
				},
				remove(name: string, options: any) {
					res.cookies.set({ name, value: '', ...options })
				},
			},
		}
	)

	const {
		data: { user },
	} = await supabase.auth.getUser()

	const isStudio = req.nextUrl.pathname.startsWith('/studio')
	const isAdmin = req.nextUrl.pathname.startsWith('/admin')

	if ((isStudio || isAdmin) && !user) {
		const redirectUrl = req.nextUrl.clone()
		redirectUrl.pathname = '/'
		redirectUrl.searchParams.set('auth', 'required')
		return NextResponse.redirect(redirectUrl)
	}

	return res
}

export const config = {
	matcher: ['/studio/:path*', '/admin/:path*'],
}


