import { useQuery } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";

/** False for people who only ever signed in with Google. Undefined while loading. */
export function useHasPassword(): boolean | undefined {
  const { data } = useQuery({
    queryKey: ["sign-in-methods"],
    queryFn: async () => {
      const { data: accounts, error } = await authClient.listAccounts();
      if (error) throw new Error(error.message);
      return accounts.some((a) => a.providerId === "credential");
    },
  });
  return data;
}
