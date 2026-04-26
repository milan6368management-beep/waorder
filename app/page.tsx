export default function Home() {
  const tenantId = "ac86bfec-e749-4597-bd06-11d86d4ab7eb"; // O'First

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white p-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-4xl font-bold mb-2">WaOrder MVP</h1>
        <p className="text-slate-400 mb-8">WhatsApp Commerce Platform</p>

        <div className="bg-slate-700 rounded-lg p-6 mb-6">
          <h2 className="text-2xl font-semibold mb-4">API Endpoints</h2>

          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-mono text-green-400">
                GET /api/health
              </h3>
              <p className="text-slate-300 text-sm">
                Check server status & database connection
              </p>
              <a
                href="/api/health"
                className="text-blue-400 hover:text-blue-300 text-sm mt-1 inline-block"
              >
                → Test
              </a>
            </div>

            <div className="border-t border-slate-600 pt-4">
              <h3 className="text-lg font-mono text-green-400">
                GET /api/menus?tenant_id=...
              </h3>
              <p className="text-slate-300 text-sm">
                Get menu structure (categories + items)
              </p>
              <a
                href={`/api/menus?tenant_id=${tenantId}`}
                className="text-blue-400 hover:text-blue-300 text-sm mt-1 inline-block"
              >
                → Test for O&apos;First
              </a>
            </div>

            <div className="border-t border-slate-600 pt-4">
              <h3 className="text-lg font-mono text-green-400">
                GET /api/orders?tenant_id=...
              </h3>
              <p className="text-slate-300 text-sm">List all orders for tenant</p>
              <a
                href={`/api/orders?tenant_id=${tenantId}`}
                className="text-blue-400 hover:text-blue-300 text-sm mt-1 inline-block"
              >
                → Test for O&apos;First
              </a>
            </div>

            <div className="border-t border-slate-600 pt-4">
              <h3 className="text-lg font-mono text-green-400">
                POST /api/orders
              </h3>
              <p className="text-slate-300 text-sm">Create new order</p>
              <code className="block text-xs bg-slate-800 p-3 rounded mt-2 text-slate-300 overflow-x-auto">
                {`{
  "tenant_id": "${tenantId}",
  "customer_phone": "+212612345678",
  "customer_name": "Client",
  "items_json": [{"id": "item1", "qty": 2}],
  "total_price": 100
}`}
              </code>
            </div>

            <div className="border-t border-slate-600 pt-4">
              <h3 className="text-lg font-mono text-green-400">
                POST /api/sessions
              </h3>
              <p className="text-slate-300 text-sm">Start WhatsApp session</p>
              <code className="block text-xs bg-slate-800 p-3 rounded mt-2 text-slate-300 overflow-x-auto">
                {`{
  "tenant_id": "${tenantId}",
  "user_phone": "+212612345678"
}`}
              </code>
            </div>
          </div>
        </div>

        <div className="bg-slate-700 rounded-lg p-6 mt-6">
          <h2 className="text-xl font-semibold mb-3">Info</h2>
          <p className="text-slate-300 text-sm">
            Tenant O&apos;First: <code className="bg-slate-800 px-2 py-1 rounded">{tenantId}</code>
          </p>
        </div>
      </div>
    </main>
  );
}
