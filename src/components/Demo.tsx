import { openDemo } from '@/app/actions'
import { ActionForm, Submit } from './ActionForm'

export function DemoButtons() {
  return (
    <ActionForm action={openDemo} className="demo-buttons">
      <Submit name="side" value="student" className="button">Try it as a student</Submit>
      <Submit name="side" value="staff" className="button quiet">Try the studio office</Submit>
    </ActionForm>
  )
}
