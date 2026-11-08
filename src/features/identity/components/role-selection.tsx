import type { Role } from '../schemas'
export function RoleSelection({
  roles,
  selected,
  onChange,
  disabled = false,
}: {
  roles: Role[]
  selected: string[]
  onChange: (codes: string[]) => void
  disabled?: boolean
}) {
  return (
    <fieldset className="identity-choices" disabled={disabled}>
      <legend>Vai trò của tài khoản</legend>
      {roles.map((role) => (
        <label key={role.code}>
          <input
            type="checkbox"
            checked={selected.includes(role.code)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...selected, role.code]
                  : selected.filter((code) => code !== role.code),
              )
            }
          />
          <span>
            {role.name} <small>({role.code})</small>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
