import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

export const FAKE_USER = {
  id: "fake-user-john-doe",
  name: "John Doe",
  email: "john@example.com",
  image: null,
};

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Dev Login",
      credentials: {},
      async authorize() {
        return FAKE_USER;
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token }) {
      token.sub = FAKE_USER.id;
      return token;
    },
    async session({ session }) {
      if (session.user) {
        (session.user as { id: string }).id = FAKE_USER.id;
        session.user.name = FAKE_USER.name;
        session.user.email = FAKE_USER.email;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
};
