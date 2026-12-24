from enum import StrEnum


class Role(StrEnum):
    CUSTOMER = "CUSTOMER"
    DRIVER = "DRIVER"
    PROVIDER = "PROVIDER"
    OPERATOR = "OPERATOR"
    SUPERVISOR = "SUPERVISOR"
    ADMIN = "ADMIN"
    REGISTRAR = "REGISTRAR"

    @property
    def code(self) -> str:
        """af_roles.role_code"""
        return self.value.lower()

    @property
    def surface(self) -> str:
        return "mobile" if self in MOBILE_ROLES else "dashboard"

    @property
    def event_role(self) -> str:
        """actorRole in booking events (contract has no REGISTRAR)."""
        return "ADMIN" if self is Role.REGISTRAR else self.value


MOBILE_ROLES = {Role.CUSTOMER, Role.DRIVER, Role.PROVIDER}
OPS_ROLES = {Role.OPERATOR, Role.SUPERVISOR}
ADMIN_ROLES = {Role.ADMIN, Role.REGISTRAR}
STAFF_ROLES = OPS_ROLES | ADMIN_ROLES

# When one user holds several roles, the first one that fits the sign-in surface wins.
ROLE_PRECEDENCE = [Role.SUPERVISOR, Role.OPERATOR, Role.ADMIN, Role.REGISTRAR, Role.DRIVER, Role.PROVIDER, Role.CUSTOMER]


def role_from_code(code: str) -> Role | None:
    try:
        return Role(code.upper())
    except ValueError:
        return None
