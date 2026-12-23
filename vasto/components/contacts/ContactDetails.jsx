'use client';
import {useId} from 'react';
import {FiPhone,FiMail,FiArrowUpRight} from 'react-icons/fi';
import {useLanguage} from '@/components/header/LanguageContext';
import contentpt from '@/assets/contentpt.json';
import contenten from '@/assets/contenten.json';
import s from './ContactDetails.module.css';
export default function ContactDetails({sectionBackground='gray',wide=true}){
 const headingId=useId();
 const {language}=useLanguage();const en=language==='en';const contacts=(en?contenten:contentpt).homeContacts;const {phone,mail}=contacts.text[0];
 return <section className={`${s.section} ${sectionBackground==='white'?s.white:s.gray}`} aria-labelledby={headingId}><div className={`${s.inner} ${wide?'':s.compact}`}>
  <div className={s.layout}><div className={s.intro}><span className={s.eyebrow}>{en?'Customer support':'Apoio ao cliente'}</span><h2 id={headingId}>{en?'Talk to our team.':'Fale com a nossa equipa.'}</h2><p>{en?'Questions about products, dimensions, configurations or an order? Contact our team by phone or email.':'Tem dúvidas sobre produtos, medidas, configurações ou uma encomenda? Contacte-nos por telefone ou email.'}</p><div className={s.locations}>{contacts.text.map(c=><span key={c.location}>{c.location}</span>)}</div></div>
   <div><div data-surface-card className={s.contactList}><a className={s.contactRow} href={`tel:${phone.replace(/\s/g,'')}`}><span className={s.icon}><FiPhone aria-hidden="true"/></span><span className={s.copy}><small>{en?'Call the team':'Ligue à equipa'}</small><strong>{phone}</strong></span><FiArrowUpRight className={s.arrow} aria-hidden="true"/></a><a className={s.contactRow} href={`mailto:${mail}`}><span className={`${s.icon} ${s.emailIcon}`}><FiMail aria-hidden="true"/></span><span className={s.copy}><small>{en?'Email us':'Escreva-nos'}</small><strong>{mail}</strong></span><FiArrowUpRight className={s.arrow} aria-hidden="true"/></a></div><p className={s.note}>{en?'If you would like to visit us, contact the team first to confirm the location and availability.':'Se pretender visitar-nos, contacte primeiro a equipa para confirmar a localização e a disponibilidade.'}</p></div>
  </div>
 </div></section>;
}
