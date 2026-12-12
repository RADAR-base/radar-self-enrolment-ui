// Ory flow interfaces shared between auth-ui and portal

export interface IOryUiNodeAttributes {
  name: string
  type: string
  value?: string
  disabled?: boolean
  node_type?: string
}

export interface IOryMessage {
  id: number
  text: string
  type: string
  context?: any
}

export interface IOryUiNode {
  type: string
  group: string
  attributes: IOryUiNodeAttributes
  messages: IOryMessage[]
  meta: any
}

export interface IOryUi {
  action: string
  method: string
  nodes: IOryUiNode[]
  messages?: IOryMessage[]
}

export interface IOryContinueWith {
  action: string
  flow?: { id: string; url?: string }
  redirect_browser_to?: string
}

export interface IOryLoginFlow {
  id: string
  ui: IOryUi
  continue_with?: IOryContinueWith[]
  refresh?: boolean
  request_url?: string
  oauth2_login_challenge?: string
}

export interface IOryRegistrationFlow {
  id: string
  ui: IOryUi
  continue_with?: IOryContinueWith[]
}

export interface IOryRecoveryFlow {
  id: string
  ui: IOryUi
  state: string
}

export interface IOryVerificationFlow {
  id: string
  ui: IOryUi
  state: string
}

export interface IOrySettingsFlow {
  id: string
  ui: IOryUi
  state: string
}

export interface IOryErrorFlow {
  error: {
    code: number
    id: string
    message: string
    reason: string
    request: string
    status: string
  }
  redirect_browser_to?: string
}
