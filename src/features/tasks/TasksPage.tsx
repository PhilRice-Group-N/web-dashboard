import { ClipboardList } from 'lucide-react'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { EmptyState } from '@/components/ui/primitives'

/** Evaluator home. Blinded rating and adjudication tasks come with api-server #22. */
export default function TasksPage() {
  return (
    <>
      <Topbar title="Evaluation tasks" subtitle="Kernels assigned to you for blind chalkiness assessment." />
      <PageBody>
        <EmptyState
          icon={<ClipboardList className="size-5" />}
          title="No tasks yet"
          body="When a researcher assigns you kernels to evaluate, they appear here. You’ll judge each kernel without seeing the model’s answer."
        />
      </PageBody>
    </>
  )
}
