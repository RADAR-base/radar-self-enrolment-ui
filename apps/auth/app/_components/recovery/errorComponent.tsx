import { Alert, AlertTitle } from "@mui/material"


interface ErrorComponentProps {
  title: string
  message: string
}

export function ErrorComponent(props: ErrorComponentProps) {
  return (
    <Alert severity="error">
      <AlertTitle>{props.title}</AlertTitle>
      {props.message}
    </Alert>
  )
}
