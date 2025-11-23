import React from 'react'
import { NavLink } from 'react-router-dom'
import '../customer.css'

export default function CustomerSidebar(){
  return (
    <aside className="c-sidebar">
      <nav className="c-sidenav" aria-label="Customer">
        <NavLink to="/menu" className={({isActive})=>`c-slink ${isActive?'active':''}`}>
          <i className="bi bi-egg-fried"></i>
          <span>Menu</span>
        </NavLink>
        <NavLink to="/track" className={({isActive})=>`c-slink ${isActive?'active':''}`}>
          <i className="bi bi-truck"></i>
          <span>Track Order</span>
        </NavLink>
        <NavLink to="/history" className={({isActive})=>`c-slink ${isActive?'active':''}`}>
          <i className="bi bi-clock-history"></i>
          <span>History</span>
        </NavLink>
        <NavLink to="/profile" className={({isActive})=>`c-slink ${isActive?'active':''}`}>
          <i className="bi bi-person-circle"></i>
          <span>Profile</span>
        </NavLink>
        <NavLink to="/cart" className={({isActive})=>`c-slink ${isActive?'active':''}`}>
          <i className="bi bi-bag"></i>
          <span>Cart</span>
        </NavLink>
      </nav>
    </aside>
  )
}
