import type { SoftDelete, Timestamps } from "./common";

export type UserRole = "admin" | "user";

export type User = SoftDelete &
  Timestamps & {
    id: number;
    email: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    role: UserRole;
    photo_url: string | null;
    is_active: boolean;
    is_superuser?: boolean;
    username?: string;
    must_change_password?: boolean;
  };

export type UserPublic = Pick<
  User,
  "id" | "first_name" | "last_name" | "photo_url" | "phone" | "email"
>;

export type AuthTokens = {
  access: string;
  refresh: string;
};

export type AuthLoginResponse = AuthTokens & {
  user: User;
};
