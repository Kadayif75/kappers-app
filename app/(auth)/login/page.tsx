import LoginForm from './LoginForm'

export const metadata = { title: 'Inloggen | BARBR' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ herstel?: string; registered?: string; mail?: string; account?: string }> }) {
  const { herstel, registered, mail, account } = await searchParams
  const accountNotice = account === 'bevestigd' ? 'De bevestigingslink is verwerkt. Je kunt inloggen.'
    : account === 'controleren' ? 'Controleer of je alle bevestigingslinks hebt geopend in de browser waar je de wijziging aanvroeg.' : undefined
  return <LoginForm recovery={herstel === '1'} mailWarning={mail} registered={registered === 'true'} accountNotice={accountNotice} />
}
