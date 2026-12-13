import React from 'react';
import { Headphones, Mail, MessageCircle, Phone } from 'lucide-react';

const supportEmail = 'mineshrathwa46@gmail.com';
const supportPhone = '+917861964761';
const whatsappNumber = supportPhone.replace(/\D/g, '');

const faqs = [
  {
    question: 'How do I add a product to my inventory?',
    answer: 'Open Products & Stock and choose Add Product. Enter the product details, price, and available stock, then save.'
  },
  {
    question: 'How do I record a sale?',
    answer: 'Open Record Sale (POS), add products and quantities to the cart, select a payment method, and complete the sale.'
  },
  {
    question: 'How can I print an invoice?',
    answer: 'After recording a sale, open its receipt and select Print invoice. You can also choose Save as PDF in your browser print dialog.'
  },
  {
    question: 'How do I add a manager or cashier?',
    answer: 'A Business Owner can open Staff Accounts from the navigation menu and create an account with the Manager or Cashier role.'
  },
  {
    question: 'Where can I update my shop details?',
    answer: 'Business Owners can open Shop Profile to update the shop name, category, address, GST number, contact number, and logo.'
  }
];

export const SupportView: React.FC = () => (
  <div className="space-y-6 max-w-4xl">
    <header>
      <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
        <Headphones className="w-6 h-6 text-indigo-600" />
        Customer Support
      </h1>
      <p className="text-xs sm:text-sm text-slate-500 mt-1">
        Need a hand? Contact us or browse common questions.
      </p>
    </header>

    <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <a
        href={`mailto:${supportEmail}?subject=${encodeURIComponent('STOCKTINE support request')}`}
        className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-indigo-300 hover:shadow-sm transition-all"
      >
        <Mail className="w-5 h-5 text-indigo-600 mb-3" />
        <p className="text-xs font-black text-slate-900">Email support</p>
        <p className="text-[11px] text-slate-500 mt-1 break-all">{supportEmail}</p>
      </a>
      <a
        href={`tel:${supportPhone}`}
        className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-indigo-300 hover:shadow-sm transition-all"
      >
        <Phone className="w-5 h-5 text-indigo-600 mb-3" />
        <p className="text-xs font-black text-slate-900">Call support</p>
        <p className="text-[11px] text-slate-500 mt-1">{supportPhone}</p>
      </a>
      <a
        href={`https://wa.me/${whatsappNumber}`}
        target="_blank"
        rel="noreferrer"
        className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-emerald-300 hover:shadow-sm transition-all"
      >
        <MessageCircle className="w-5 h-5 text-emerald-600 mb-3" />
        <p className="text-xs font-black text-slate-900">WhatsApp</p>
        <p className="text-[11px] text-slate-500 mt-1">Chat with our support team</p>
      </a>
    </section>

    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
      <h2 className="text-base font-black text-slate-900 mb-4">Frequently asked questions</h2>
      <div className="divide-y divide-slate-100">
        {faqs.map((faq) => (
          <details key={faq.question} className="group py-3 first:pt-0 last:pb-0">
            <summary className="cursor-pointer list-none text-xs font-bold text-slate-800 flex items-center justify-between gap-3">
              {faq.question}
              <span className="text-indigo-600 text-base leading-none group-open:rotate-45 transition-transform" aria-hidden="true">+</span>
            </summary>
            <p className="text-xs text-slate-500 leading-relaxed mt-2 pr-6">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  </div>
);
