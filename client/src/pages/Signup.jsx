import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function Signup() {
  const { signup } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = (event) => {
    setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }))
    setErrors((previous) => ({ ...previous, [event.target.name]: undefined }))
  }

  const validate = () => {
    const found = {}
    if (!form.name.trim()) found.name = 'Name is required.'
    if (!form.email.trim()) found.email = 'Email is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = 'Please enter a valid email address.'
    if (!form.password) found.password = 'Password is required.'
    else if (form.password.length < 8) found.password = 'Password must be at least 8 characters.'
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) found.password = 'Password must contain at least one letter and one number.'
    if (!form.confirmPassword) found.confirmPassword = 'Please confirm your password.'
    else if (form.confirmPassword !== form.password) found.confirmPassword = 'Passwords do not match.'
    return found
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const found = validate()
    setErrors(found)
    setServerError('')
    if (Object.keys(found).length) return
    setLoading(true)
    try {
      await signup(form.name.trim(), form.email.trim(), form.password)
      navigate('/', { replace: true })
    } catch (error) {
      setServerError(error.message)
      setLoading(false)
    }
  }

  const field = (name, label, type, autoComplete) => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} autoComplete={autoComplete} value={form[name]} onChange={handleChange}
        aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${name}-error` : undefined} />
      {errors[name] && <p id={`${name}-error`} className="field-error">{errors[name]}</p>}
    </div>
  )

  const passwordType = showPassword ? 'text' : 'password'
  return (
    <main className="auth-page">
      <form className="card auth-card" onSubmit={handleSubmit} noValidate>
        <div className="brand brand-large"><span className="brand-mark" aria-hidden="true">💧</span> Sweety</div>
        <p className="muted center">Create your account</p>
        {serverError && <p className="alert alert-error" role="alert">{serverError}</p>}
        {field('name', 'Name', 'text', 'name')}
        {field('email', 'Email', 'email', 'email')}
        {field('password', 'Password', passwordType, 'new-password')}
        {field('confirmPassword', 'Confirm password', passwordType, 'new-password')}
        <label className="check"><input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} /> Show passwords</label>
        <p className="muted small">At least 8 characters, with a letter and a number.</p>
        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>{loading ? 'Creating account…' : 'Create account'}</button>
        <p className="center small">Already have an account? <Link to="/login">Log in</Link></p>
      </form>
    </main>
  )
}
