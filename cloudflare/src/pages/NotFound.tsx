import { Link } from 'react-router-dom';

export default function NotFound({ message = "We couldn't find that page." }: { message?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-6xl font-black text-slate-300">404</p>
      <p className="text-slate-600">{message}</p>
      <Link to="/" className="text-sm font-semibold text-slate-900 underline">
        Go home
      </Link>
    </div>
  );
}
