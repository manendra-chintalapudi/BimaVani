import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
import server
from api.index import app

class HostedTests(unittest.TestCase):
    @patch.object(server, "HOSTED", True)
    def test_stateless(self):
        c=TestClient(app,headers={"X-BimaVani":"1"})
        cfg=c.get('/api/index?route=config').json()
        self.assertTrue(cfg['hosted'])
        r=c.post('/api/index?route=upload',files={'file':('fixture.txt',b'Example deductible of one thousand.')})
        self.assertEqual(r.status_code,200)
        doc=r.json()
        self.assertNotIn(doc['id'],server.uploads)
        result=c.post('/api/index?route=chat',json={'question':'deductible','local':True,'attachments':[{'name':doc['name'],'pages':doc['pages']}]})
        self.assertIn('one thousand',result.json()['sources'][0]['text'])
        self.assertEqual(c.post('/api/upload',files={'file':('huge.txt',b'x'*4400000)}).status_code,413)
