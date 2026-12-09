"use server";

import { redirect } from "next/navigation";
import { login } from "@/lib/auth";

export async function loginAction(_prev: string | null, formData: FormData): Promise<string | null> {
  const result = await login(String(formData.get("username") ?? ""), String(formData.get("password") ?? ""));
  if (result === "rate_limited") return "Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.";
  if (result === "invalid") return "Username atau password salah.";
  redirect("/");
}
