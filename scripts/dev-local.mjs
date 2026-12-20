import { execSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
let local
try {
  const output = execSync('npx --yes supabase@3.6.0 status -o json', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  local = JSON.parse(output)
} catch {
  console.error('Start Docker Desktop en de lokale Supabase-installatie met npx supabase start.')
  process.exit(1)
}

if (local.API_URL !== 'http://127.0.0.1:54321' || !local.ANON_KEY || !local.SERVICE_ROLE_KEY) {
  console.error('Lokale Supabase is niet beschikbaar. De testserver blijft uit.')
  process.exit(1)
}

console.log('Testomgeving • lokale Supabase op ' + local.API_URL)
const args = process.argv.slice(2)
const portFlag = args.findIndex(arg => arg === '--port' || arg === '-p')
const port = portFlag >= 0 ? args[portFlag + 1] : args.find(arg => arg.startsWith('--port='))?.slice(7) || process.env.PORT || '3000'
console.log('Testmail • http://127.0.0.1:54324')
const next = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', ...args], {
  stdio: 'inherit',
  env: {
    ...process.env,
    BARBR_LOCAL_TEST: '1',
    NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: local.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY,
    RESEND_API_KEY: '',
    NEXT_PUBLIC_BASE_URL: 'http://127.0.0.1:' + port,
  },
})
next.on('exit', code => { process.exitCode = code ?? 1 })
