import React, {useEffect, useRef, useState} from "react";
import {TextInput} from "@gravity-ui/uikit";
import {Button, Loader} from "./ui";

export function DemoLogin({onLogin}: {onLogin:()=>void}) {
  const [login,setLogin]=useState(""),[code,setCode]=useState("");
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const loginRef=useRef<HTMLInputElement|null>(null),codeRef=useRef<HTMLInputElement|null>(null);
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  function submit(event:React.FormEvent) {
    event.preventDefault();if(busy)return;
    if(!login.trim()||!code){setError("Введите логин и пароль.");(!login.trim()?loginRef:codeRef).current?.focus();return;}
    setError("");setBusy(true);
    timer.current=setTimeout(()=>{
      setBusy(false);
      if(login.trim()!=="admin"||code!=="admin") {setError("Неверный логин или пароль.");codeRef.current?.focus();return;}
      onLogin();
    },250);
  }
  return <section className="surface demo-login" aria-labelledby="login-title">
    <h1 id="login-title">Вход в визовый помощник</h1>
    <p className="caption">Логин — <strong>admin</strong>, пароль — <strong>admin</strong>.</p>
    <form onSubmit={submit} noValidate className="demo-login-form">
      <div className="draft-field"><label htmlFor="demo-login">Логин</label>
        <TextInput size="xl" id="demo-login" controlRef={loginRef} autoComplete="off" value={login} disabled={busy}
          controlProps={{maxLength:40,"aria-describedby":error?"login-error":undefined}}
          onUpdate={value=>{setLogin(value);setError("");}} /></div>
      <div className="draft-field"><label htmlFor="demo-code">Пароль</label>
        <TextInput size="xl" id="demo-code" type="password" controlRef={codeRef} autoComplete="off" value={code} disabled={busy}
          controlProps={{maxLength:40,"aria-describedby":error?"login-error":undefined}}
          onUpdate={value=>{setCode(value);setError("");}} /></div>
      {error&&<p id="login-error" role="alert" className="field-error">{error}</p>}
      <Button view="action" type="submit" disabled={busy}>{busy?<><Loader size="s"/> Входим…</>:"Войти"}</Button>
    </form>
  </section>;
}
