import AdminWorkspacePage from '../../admin-workspace-page'
import LoggingPanel from '../../panels/logging-panel'

type PageParams = Promise<{ locale: string }>

export default function AdminLoggingWorkspacePage({
  params,
}: {
  params: PageParams
}) {
  return (
    <AdminWorkspacePage params={params} tab="logging">
      <LoggingPanel />
    </AdminWorkspacePage>
  )
}
