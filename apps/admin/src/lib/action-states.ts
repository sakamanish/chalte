export interface SignInState {
  error: string | null;
  fieldErrors: {
    email?: string;
    password?: string;
  };
}

export interface ReviewState {
  error: string | null;
}

export interface ModerationState {
  error: string | null;
}
