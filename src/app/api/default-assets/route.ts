import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

export async function GET() {
	try {
		const dir = path.join(process.cwd(), 'public', 'gifs')
		const files = fs.existsSync(dir) ? fs.readdirSync(dir) : []
		const gifs = files
			.filter((f) => f.toLowerCase().endsWith('.gif'))
			.slice(0, 60)
			.map((f) => ({ name: f, url: `/gifs/${f}` }))
		return NextResponse.json({ gifs })
	} catch (e: any) {
		return NextResponse.json({ error: e?.message || 'failed' }, { status: 500 })
	}
}


