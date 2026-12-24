from dataclasses import dataclass, field
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from .roles import Role


@dataclass
class Principal:
    """The signed-in user, as the server sees them. Never built from client input."""

    user_id: UUID
    role: Role
    email: str | None
    name: str
    phone: str | None
    roles: list[Role] = field(default_factory=list)
    # Subject the apps know this person by (CUS-1001, AF-DRV-049, provider slug); falls back to a uuid.
    subject_id: str = ""
    driver_id: UUID | None = None
    provider_id: UUID | None = None
    provider_group: str | None = None
    provider_name: str | None = None
    # The doctor/nurse row (af_healthcare_professionals) behind a provider login, if any.
    professional_id: UUID | None = None
    # Admin-made one-time password not yet replaced: only /auth/me, change-password and sign-out work.
    must_change_password: bool = False

    @property
    def event_role(self) -> str:
        return self.role.event_role

    def public(self) -> dict:
        return {
            "id": str(self.user_id),
            "email": self.email,
            "name": self.name,
            "phone": self.phone,
            "role": self.role.value,
            "roles": [r.value for r in self.roles],
            "surface": self.role.surface,
            "subjectId": self.subject_id,
            "providerRole": self.provider_group,
            "providerName": self.provider_name,
            "mustChangePassword": self.must_change_password,
        }


def known_roles(codes) -> list[Role]:
    out = []
    for code in codes or []:
        try:
            out.append(Role(code.upper()))
        except ValueError:
            continue
    return out


async def user_roles(conn: AsyncConnection, user_id: UUID) -> list[Role]:
    rows = await conn.execute(text(
        "SELECT r.role_code FROM af_user_roles ur JOIN af_roles r ON r.id = ur.role_id WHERE ur.user_id = :u"),
        {"u": user_id})
    return known_roles(code for (code,) in rows)


# Runs on every request, so it is one round trip to the database: the account, its roles and the customer, driver
# or provider record behind it.
_PRINCIPAL = """
SELECT u.id, u.full_name, u.email, u.phone, u.account_status, COALESCE(c.must_change_password, false) AS mcp,
       ARRAY(SELECT r.role_code::text FROM af_user_roles ur JOIN af_roles r ON r.id = ur.role_id WHERE ur.user_id = u.id) AS roles,
       cp.customer_code, d.id AS driver_id, d.driver_code,
       m.id AS provider_id, m.provider_code, m.provider_group, m.provider_name,
       hp.id AS professional_id, hp.professional_type
FROM af_users u
LEFT JOIN af_user_credentials c ON c.user_id = u.id
LEFT JOIN af_customer_profiles cp ON cp.user_id = u.id
LEFT JOIN LATERAL (SELECT id, driver_code FROM af_drivers WHERE user_id = u.id AND :role = 'DRIVER' LIMIT 1) d ON true
LEFT JOIN LATERAL (SELECT pr.id, pr.provider_code, pr.provider_group, pr.provider_name
    FROM af_provider_members pm JOIN af_providers pr ON pr.id = pm.provider_id
    WHERE pm.user_id = u.id AND pm.is_active AND :role = 'PROVIDER' ORDER BY pm.created_at LIMIT 1) m ON true
LEFT JOIN LATERAL (SELECT id, professional_type FROM af_healthcare_professionals
    WHERE user_id = u.id AND :role = 'PROVIDER' ORDER BY created_at LIMIT 1) hp ON true
WHERE u.id = :u"""


async def load_principal(conn: AsyncConnection, user_id: UUID, role: Role) -> Principal | None:
    row = (await conn.execute(text(_PRINCIPAL), {"u": user_id, "role": role.value})).first()
    if row is None or row.account_status != "active":
        return None
    roles = known_roles(row.roles)
    if role not in roles:
        return None
    p = Principal(user_id=row.id, role=role, email=row.email, name=row.full_name, phone=row.phone,
                  roles=roles, subject_id=str(row.id), must_change_password=row.mcp)
    if role is Role.CUSTOMER:
        p.subject_id = row.customer_code or str(user_id)
    elif role is Role.DRIVER:
        if row.driver_id is None:
            return None  # a driver login with no af_drivers row cannot see or do anything
        p.driver_id, p.subject_id = row.driver_id, row.driver_code or str(row.driver_id)
    elif role is Role.PROVIDER:
        if row.provider_id is None:
            return None
        p.provider_id, p.subject_id = row.provider_id, row.provider_code or str(row.provider_id)
        p.provider_group, p.provider_name = row.provider_group, row.provider_name
        # A doctor or nurse on a multi-skill provider (e.g. Ambulance First's own team) works as their profession.
        p.professional_id = row.professional_id
        kind = (row.professional_type or "").strip().lower()
        if kind in ("doctor", "nurse") and p.provider_group not in ("doctor", "nurse"):
            p.provider_group = kind
    return p
