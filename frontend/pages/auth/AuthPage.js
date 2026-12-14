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
  const recovery = step !== 'password';
  const checks = passwordRules.map(([text,test])=>[text,test(password)]);
  checks.push(['Passwords match', Boolean(password) && password === confirmation]);
  const signupReady = validUsername(username) && /^\+?[\d ()-]+$/.test(phone) && /\d/.test(phone) && checks.every(([,ok])=>ok);
  function changeStep(next) { setStep(next); setMessage(''); setCode(''); }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      if (step === 'request') {
        const response = await request('/api/auth',{action:'requestCode',email,channel});
        if (mounted.current) { setStep('verify'); setMessage(response.message); }
        return;
      }
      if (step === 'verify') await request('/api/auth',{action:'verifyCode',email,channel,code});
      else if (signup) await auth.signUp({email,password,confirmPassword:confirmation,username,phone,country});
      else await auth.signIn(email,password);
      location.href='/#dashboard'; location.reload();
    } catch(e) { if(mounted.current)setMessage(e.message); }
    finally { if(mounted.current)setBusy(false); }
  }
  function field(key,label,value,setValue,props) {
    const id=mode+'-'+key;
    return h(Field,{key,id,label,hint:props.hint},h('input',{
      ...props,hint:undefined,id,value,required:true,onInput:e=>setValue(e.target.value)
    }));
  }
  return h('div',{className:'auth-page-component'},h(Badge,{tone:'accent'},'COURTSIDE CLUB'),
    h('h1',null,recovery?'Sign in with a code':signup?'Create your account':'Welcome back'),
    h('form',{className:'local-auth',onSubmit:submit},
      signup && field('username','Username',username,setUsername,{autoComplete:'username',maxLength:60,hint:'Letters and numbers only.'}),
      (!signup && !recovery) ? field('identifier','Email, username or mobile number',email,setEmail,{autoComplete:'username',maxLength:200,hint:'For mobile sign-in, include your country code.'}) : field('email','Account email',email,setEmail,{type:'email',autoComplete:'email',maxLength:200,readOnly:step==='verify'}),
      signup && h(Field,{id:'signup-country',label:'Phone country or region'},
        h('select',{id:'signup-country',autoComplete:'country',onChange:e=>setCountry(e.target.value)},
          ...callingCountries.map(({region,name,code})=>h('option',{
            key:region,value:region,selected:region===country
          },name+' (+'+code+')')))),
      signup && field('phone','Mobile number',phone,setPhone,{type:'tel',autoComplete:'tel-national',
        maxLength:40,placeholder:country==='MN'?'99112233':'National number',hint:'The selected country code is added automatically.'}),
      !recovery && field('password','Password',password,setPassword,{type:'password',autoComplete:signup?'new-password':'current-password'}),
      signup && field('confirm','Confirm password',confirmation,setConfirmation,{type:'password',autoComplete:'new-password'}),
      signup && h('ul',{className:'password-checks','aria-label':'Password requirements'},...checks.map(([text,ok])=>
        h('li',{key:text,'data-met':String(ok)},(ok?'✓ ':'○ ')+text))),
      step==='request' && h(Field,{label:'Send code by',id:'recovery-channel'},h('select',{id:'recovery-channel',onChange:e=>setChannel(e.target.value)},
        h('option',{value:'email',selected:channel==='email'},'Email'),h('option',{value:'sms',selected:channel==='sms'},'Text message to registered phone'))),
      step==='verify' && field('code','Verification code',code,setCode,{inputMode:'numeric',autoComplete:'one-time-code',pattern:'[0-9]{4,10}',maxLength:10}),
      h(Button,{type:'submit',variant:'primary',disabled:busy || (signup && !signupReady)},busy?'Please wait…':step==='request'?'Send code':step==='verify'?'Verify and sign in':signup?'Sign up':'Log in'),
      h('p',{role:'status','aria-live':'polite',className:'auth-feedback'},message)),
    !signup && h(Button,{disabled:busy,onClick:()=>changeStep(recovery?'password':'request')},recovery?'Use password':'Forgot password?'),
    step==='verify' && h(Button,{disabled:busy,onClick:()=>changeStep('request')},'Request another code'),
    !recovery && h(Button,{onClick:()=>window.navigate(signup?'login':'signup')},signup?'Already a member? Log in':'New here? Sign up'));
}
