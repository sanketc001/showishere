import { Link } from 'react-router-dom'
import { asset } from '../lib/format'

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 bg-page px-6 text-center">
      <img src={asset('illustrations/masks.png')} alt="" className="h-16 opacity-60 invert" />
      <h1 className="text-3xl font-semibold">This stage is empty</h1>
      <p className="max-w-sm text-sm text-muted">The page you are looking for has moved or never existed. Let&apos;s get you back to the show.</p>
      <Link to="/" className="btn-primary">Back to home</Link>
    </div>
  )
}
