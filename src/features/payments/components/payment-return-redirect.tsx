import { Navigate, useLocation } from 'react-router'

export function PaymentReturnRedirect() {
  const { search } = useLocation()
  return <Navigate to={'/payments/result' + search} replace />
}
