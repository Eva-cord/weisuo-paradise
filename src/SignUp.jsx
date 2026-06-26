import { useState } from 'react'
import { supabase } from './supabaseClient'

function SignUp() {
  const [inviteCode, setInviteCode] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [message, setMessage] = useState('')

  async function handleSignUp(e) {
    e.preventDefault()
    setMessage('處理中...')

    // 1. 檢查邀請碼
    const { data: codeData, error: codeError } = await supabase
      .from('invite_codes')
      .select('*')
      .eq('code', inviteCode)
      .eq('is_used', false)
      .maybeSingle()

    console.log('輸入的邀請碼:', JSON.stringify(inviteCode))
    console.log('查詢結果 codeData:', codeData)
    console.log('查詢錯誤 codeError:', codeError)

    if (codeError || !codeData) {
      setMessage('邀請碼無效或已被使用。')
      return
    }

    // 2. 建立帳號
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
    })
    if (authError) {
      setMessage('註冊失敗：' + authError.message)
      return
    }
    const userId = authData.user.id

    // 3. 建立 profile
    const { error: profileError } = await supabase
      .from('profiles')
      .insert({ user_id: userId, nickname })
    if (profileError) {
      setMessage('profile 建立失敗：' + profileError.message)
      return
    }

    // 4. 標記邀請碼為已使用
    const { data: updateData, error: updateError } = await supabase
      .from('invite_codes')
      .update({ is_used: true, used_by: userId })
      .eq('code', inviteCode)
      .select()

    console.log('更新結果:', updateData)
    console.log('更新錯誤:', updateError)

    if (updateError) {
      setMessage('邀請碼標記失敗：' + updateError.message)
      return
    }

    setMessage('註冊成功！')
  }

  return (
    <form onSubmit={handleSignUp} style={{ padding: '40px', maxWidth: '300px' }}>
      <h2>註冊</h2>
      <input placeholder="邀請碼" value={inviteCode} onChange={e => setInviteCode(e.target.value)} required /><br /><br />
      <input placeholder="暱稱" value={nickname} onChange={e => setNickname(e.target.value)} required /><br /><br />
      <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required /><br /><br />
      <input type="password" placeholder="密碼（至少6字元）" value={password} onChange={e => setPassword(e.target.value)} required /><br /><br />
      <button type="submit">註冊</button>
      <p>{message}</p>
    </form>
  )
}

export default SignUp