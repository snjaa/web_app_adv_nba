import {callingCountries} from '../../js/core/calling-codes.js';
import {h,useState,useEffect,useRef} from '../../js/core/runtime.js';
import {Button,Field,Badge} from '../../js/components/ui.js';
import {auth,request} from '../../js/services/api.js';
import {passwordRules,validUsername} from '../../js/core/signup-rules.js';

export function AuthPage({mode='login'}) {
  const signup = mode === 'signup';
  const [email,setEmail]=useState(''), [password,setPassword]=useState('');
  const [username,setUsername]=useState(''), [phone,setPhone]=useState(''), [confirmation,setConfirmation]=useState('');
  const [country,setCountry]=useState('MN');
  const [step,setStep]=useState('password'), [channel,setChannel]=useState('email'), [code,setCode]=useState('');
  const [message,setMessage]=useState(''), [busy,setBusy]=useState(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [session,setSession]=useState(null);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    if (step!=='sms' || !session) return;
    const timer=setInterval(()=>{
      setNow(Date.now());
      if (Date.now()>=session.expiresAt) clearInterval(timer);
    },1000);
    return ()=>clearInterval(timer);
  },[step,session]);
  const recovery = !signup && step !== 'password';
  const checks = passwordRules.map(([text,test])=>[text,test(password)]);
  checks.push(['Passwords match', Boolean(password) && password === confirmation]);
  const signupReady = validUsername(username) && /^\+?[\d ()-]+$/.test(phone) && /\d/.test(phone) && checks.every(([,ok])=>ok);
  function changeStep(next) { setStep(next); setMessage(''); setCode(''); }
  const details = {email,password,confirmPassword:confirmation,username,phone,country};
  async function startVerification() {
    setBusy(true); setMessage('');
    try {
      const data=await request('/api/auth',{action:'startSignupVerification',...details});
      setSession(data);
      setNow(Date.now());
      changeStep('sms');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (signup && step==='password') return startVerification();
    setBusy(true); setMessage('');
    try {
      if (step === 'request') {
        const response = await request('/api/auth',{action:'requestCode',email,channel});
        if (mounted.current) { setStep('verify'); setMessage(response.message); }
        return;
      }
      if (step === 'verify') await request('/api/auth',{action:'verifyCode',email,channel,code});
      else if (signup) await auth.signUp({...details,sessionId:session.sessionId});
      else await auth.signIn(email,password);
      location.href='/#dashboard'; location.reload();
    } catch(e) { if(mounted.current)setMessage(e.message); }
    finally { if(mounted.current)setBusy(false); }
  }
  function field(key,label,value,setValue,props) {
    const id=mode+'-'+key;
    return h(Field,{key,id,label,hint:props.hint},h('input',{
      ...props,hint:undefined,id,value,disabled:busy,required:true,onInput:e=>setValue(e.target.value)
    }));
  }
  if (step==='sms') {
    const seconds = Math.max(0,Math.ceil((session.expiresAt-now)/1000));
    const time = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    const smsUri = 'sms:'+session.shortcode+'?body='+encodeURIComponent(session.text);
    return h('div',{className:'auth-page-component'},
      h(Badge,{tone:'accent'},'COURTSIDE CLUB'),
      h('h1',null,'Verify your mobile number'),
      h('p',null,'Send the exact text below from +976 '+phone.replace(/[^0-9]/g,'').slice(-8)+'. Then return here to finish signing up.'),
      seconds ? h('div',{className:'signup-instructions'},
        h('div',null,'Send to',h('strong',null,session.shortcode)),
        h('div',null,'Message',h('strong',null,session.text)),
        h('div',null,'Expires in',h('span',null,time)),
        h('a',{href:smsUri},'Open SMS app')) : h('p',null,'This verification has expired.'),
      h('form',{className:'local-auth',onSubmit:seconds?submit:e=>{e.preventDefault();startVerification();}},
        h(Button,{type:'submit',variant:'primary',disabled:busy},
          busy?'Please wait…':seconds?'I sent the SMS · Verify and sign up':'Start new verification'),
        h('p',{role:'status',className:'auth-feedback'},message)),
      h(Button,{disabled:busy,onClick:()=>changeStep('password')},'Edit details'));
  }
  return h('div',{className:'auth-page-component'},h(Badge,{tone:'accent'},'COURTSIDE CLUB'),
    h('h1',null,recovery?'Sign in with a code':signup?'Create your account':'Welcome back'),
    h('form',{className:'local-auth',onSubmit:submit},
      signup && field('username','Username',username,setUsername,{autoComplete:'username',maxLength:60,hint:'Letters and numbers only.'}),
      (!signup && !recovery) ? field('identifier','Email, username or mobile number',email,setEmail,{autoComplete:'username',maxLength:200,hint:'For mobile sign-in, include your country code.'}) : field('email','Account email',email,setEmail,{type:'email',autoComplete:'email',maxLength:200,readOnly:step==='verify'}),
      signup && h(Field,{id:'signup-country',label:'Phone country or region'},
        h('select',{id:'signup-country',disabled:busy,autoComplete:'country',onChange:e=>setCountry(e.target.value)},
          ...callingCountries.map(({region,name,code})=>h('option',{
            key:region,value:region,selected:region===country
          },name+' (+'+code+')')))),
      signup && field('phone','Mobile number',phone,setPhone,{type:'tel',autoComplete:'tel-national',
        maxLength:40,placeholder:country==='MN'?'99112233':'National number',hint:'SMS verification is available for Mongolian numbers (+976) only.'}),
      !recovery && field('password','Password',password,setPassword,{type:'password',autoComplete:signup?'new-password':'current-password'}),
      signup && field('confirm','Confirm password',confirmation,setConfirmation,{type:'password',autoComplete:'new-password'}),
      signup && h('ul',{className:'password-checks','aria-label':'Password requirements'},...checks.map(([text,ok])=>
        h('li',{key:text,'data-met':String(ok)},(ok?'✓ ':'○ ')+text))),
      step==='request' && h(Field,{label:'Send code by',id:'recovery-channel'},h('select',{id:'recovery-channel',onChange:e=>setChannel(e.target.value)},
        h('option',{value:'email',selected:channel==='email'},'Email'),h('option',{value:'sms',selected:channel==='sms'},'Text message to registered phone'))),
      step==='verify' && field('code','Verification code',code,setCode,{inputMode:'numeric',autoComplete:'one-time-code',pattern:'[0-9]{4,10}',maxLength:10}),
      h(Button,{type:'submit',variant:'primary',disabled:busy || (signup && (!signupReady || country!=='MN'))},busy?'Please wait…':step==='request'?'Send code':step==='verify'?'Verify and sign in':signup?'Verify mobile number':'Log in'),
      h('p',{role:'status','aria-live':'polite',className:'auth-feedback'},message)),
    !signup && h(Button,{disabled:busy,onClick:()=>changeStep(recovery?'password':'request')},recovery?'Use password':'Forgot password?'),
    step==='verify' && h(Button,{disabled:busy,onClick:()=>changeStep('request')},'Request another code'),
    !recovery && h(Button,{onClick:()=>window.navigate(signup?'login':'signup')},signup?'Already a member? Log in':'New here? Sign up'));
}
