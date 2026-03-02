"use client";

import { signIn } from "next-auth/react";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-sm w-full space-y-8 p-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900">Find Me Hotels</h1>
          <p className="mt-2 text-gray-600">
            Your AI-powered hotel concierge
          </p>
        </div>
        <button
          onClick={() => signIn("credentials", { callbackUrl: "/" })}
          className="w-full flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 rounded-lg shadow-sm bg-white hover:bg-gray-50 transition-colors"
        >
          <span className="text-sm font-medium text-gray-700">
            Sign in as John Doe (Dev)
          </span>
        </button>
      </div>
    </div>
  );
}
