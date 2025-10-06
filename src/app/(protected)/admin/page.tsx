import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

function toCSV(rows: any[], headers: string[]) {
	const h = headers.join(',')
	const body = rows
		.map((r) => headers.map((k) => JSON.stringify(r[k] ?? '')).join(','))
		.join('\n')
	return [h, body].join('\n')
}

export default async function AdminPage() {
	const supabase = createSupabaseServerClient()
	const { data: userRes } = await supabase.auth.getUser()
	if (!userRes.user) return null
	const { data: profileRes } = await supabase
		.from('users')
		.select('id, admin')
		.eq('id', userRes.user.id)
		.single()
	if (!profileRes?.admin) {
		return <main className="min-h-screen p-8 bg-black text-white">Access denied.</main>
	}
    const { data: emails } = await supabase.from('emails').select('*').order('created_at', { ascending: false })
    const admin = createSupabaseAdminClient()
    const { data: users } = await admin.auth.admin.listUsers()

	return (
		<main className="min-h-screen p-8 bg-black text-white">
			<h1 className="text-3xl font-semibold">Admin</h1>
			<section className="mt-8">
				<div className="flex items-center justify-between">
					<h2 className="text-xl font-medium">Emails</h2>
					<form action={`/admin/emails.csv`}>
						<button className="px-3 py-2 rounded bg-white text-black">Export CSV</button>
					</form>
				</div>
				<div className="mt-4 bg-white/5 rounded overflow-auto">
					<table className="w-full text-left text-sm">
						<thead>
							<tr className="text-gray-300">
								<th className="p-3">Address</th>
								<th className="p-3">Created</th>
							</tr>
						</thead>
						<tbody>
							{emails?.map((e) => (
								<tr key={e.id} className="border-t border-white/10">
									<td className="p-3">{e.address}</td>
									<td className="p-3">{new Date(e.created_at).toLocaleString()}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>
			<section className="mt-8">
				<h2 className="text-xl font-medium">Users</h2>
				<div className="mt-4 bg-white/5 rounded overflow-auto">
					<table className="w-full text-left text-sm">
						<thead>
							<tr className="text-gray-300">
								<th className="p-3">Email</th>
								<th className="p-3">Id</th>
								<th className="p-3">Created</th>
							</tr>
						</thead>
						<tbody>
							{users?.users.map((u) => (
								<tr key={u.id} className="border-t border-white/10">
									<td className="p-3">{u.email}</td>
									<td className="p-3">{u.id}</td>
									<td className="p-3">{new Date(u.created_at).toLocaleString()}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>
		</main>
	)
}


