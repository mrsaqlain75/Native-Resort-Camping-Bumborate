import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, ShieldCheck, UserCog, UserRound } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const USERNAME_RULE = /^[a-z0-9._-]{3,32}$/;
const USERNAME_HINT = "3–32 characters: lowercase letters, numbers, dot, underscore or hyphen.";

function ChangeUsernameCard({ current }: { current: string }) {
  const utils = trpc.useUtils();
  const [newUsername, setNewUsername] = useState("");
  const [password, setPassword] = useState("");
  const mutation = trpc.account.changeUsername.useMutation({
    onSuccess: (data) => {
      toast.success(`Username changed to "${data.username}"`, {
        description: "Use it the next time you log in.",
      });
      setNewUsername("");
      setPassword("");
      utils.auth.me.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const normalized = newUsername.trim().toLowerCase();
  const invalid = normalized.length > 0 && !USERNAME_RULE.test(normalized);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <UserRound className="h-5 w-5 text-[var(--primary)]" />
          Username
        </CardTitle>
        <CardDescription>
          You log in as <span className="font-semibold text-[var(--foreground)]">{current}</span>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!normalized || invalid) return;
            mutation.mutate({ newUsername: normalized, currentPassword: password });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="new-username">New username</Label>
            <Input
              id="new-username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder={current}
            />
            <p className={invalid ? "text-xs text-[var(--destructive)]" : "text-xs text-[var(--muted-foreground)]"}>
              {USERNAME_HINT}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="username-current-password">Current password</Label>
            <Input
              id="username-current-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={mutation.isPending || !normalized || invalid || !password}>
            {mutation.isPending ? "Saving..." : "Change Username"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ChangePasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const mutation = trpc.account.changePassword.useMutation({
    onSuccess: (data) => {
      // Keep this device signed in with the new session.
      localStorage.setItem("auth_token", data.token);
      toast.success("Password changed", {
        description: "All other devices have been signed out.",
      });
      setCurrent("");
      setNext("");
      setConfirm("");
    },
    onError: (err) => toast.error(err.message),
  });

  const tooShort = next.length > 0 && next.length < 8;
  const mismatch = confirm.length > 0 && next !== confirm;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[var(--primary)]" />
          Password
        </CardTitle>
        <CardDescription>Changing it signs you out on every other device.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (tooShort || mismatch || !next) return;
            mutation.mutate({ currentPassword: current, newPassword: next });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            {tooShort && (
              <p className="text-xs text-[var(--destructive)]">At least 8 characters.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {mismatch && (
              <p className="text-xs text-[var(--destructive)]">Passwords don't match.</p>
            )}
          </div>
          <Button
            type="submit"
            disabled={mutation.isPending || !current || !next || tooShort || mismatch || next !== confirm}
          >
            {mutation.isPending ? "Saving..." : "Change Password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ResetOtherPasswordCard() {
  const { data: users } = trpc.account.listUsers.useQuery();
  const [userId, setUserId] = useState<string>("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const mutation = trpc.account.resetPassword.useMutation({
    onSuccess: (data) => {
      toast.success(`Password reset for "${data.username}"`, {
        description: "Tell them the new password. They've been signed out everywhere.",
      });
      setNext("");
      setConfirm("");
    },
    onError: (err) => toast.error(err.message),
  });

  const tooShort = next.length > 0 && next.length < 8;
  const mismatch = confirm.length > 0 && next !== confirm;
  const selected = users?.find((u) => String(u.id) === userId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <UserCog className="h-5 w-5 text-[var(--primary)]" />
          Reset another user's password
        </CardTitle>
        <CardDescription>
          For when the manager forgets their password. Set a new one here and tell them.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!selected || tooShort || mismatch || !next) return;
            if (!window.confirm(`Reset the password for "${selected.username}"? They will be signed out on all devices.`)) return;
            mutation.mutate({ userId: selected.id, newPassword: next });
          }}
        >
          <div className="space-y-1.5">
            <Label>Account</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger>
                <SelectValue placeholder="Select an account" />
              </SelectTrigger>
              <SelectContent>
                {(users ?? []).map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.username} ({u.role === "admin" ? "Owner" : u.role === "manager" ? "Manager" : u.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password">New password</Label>
            <Input
              id="reset-new-password"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            {tooShort && (
              <p className="text-xs text-[var(--destructive)]">At least 8 characters.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm-password">Confirm new password</Label>
            <Input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {mismatch && (
              <p className="text-xs text-[var(--destructive)]">Passwords don't match.</p>
            )}
          </div>
          <Button
            type="submit"
            variant="outline"
            disabled={mutation.isPending || !selected || !next || tooShort || mismatch || next !== confirm}
          >
            {mutation.isPending ? "Resetting..." : "Reset Password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function AccountPage() {
  const { user } = useAuth();
  if (!user) return null;
  const isOwner = user.role === "admin";

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-serif flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-[var(--primary)]" />
          Account
        </h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Change how you log in.
          {!isOwner && " Forgot your password? Ask the owner to reset it."}
        </p>
      </div>
      <ChangeUsernameCard current={user.username} />
      <ChangePasswordCard />
      {isOwner && <ResetOtherPasswordCard />}
    </div>
  );
}
