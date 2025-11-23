import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../customer-menu.css'

export default function Product(){
  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container"><h2>Product</h2><p>Details coming soon.</p></div>
    </div>
  )
}
